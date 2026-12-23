import { Component, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { EmailAuthProvider, getAuth, reauthenticateWithCredential, updatePassword, updateProfile } from 'firebase/auth';

@Component({ selector: 'user-profile', imports: [FormsModule], template: `
<form class="card" #n="ngForm" (ngSubmit)="saveName()"><h2>Profil saya</h2>
  <label>Email<input [value]="user?.email" readonly></label>
  <label>Nama tampilan<input name="name" [(ngModel)]="name" maxlength="80" placeholder="Nama Anda"></label>
  <button [disabled]="busy()">Simpan nama</button></form>
<form class="card" #f="ngForm" (ngSubmit)="change()"><h2>Ganti password</h2>
  <label>Password saat ini<input name="old" [type]="show() ? 'text' : 'password'" [(ngModel)]="current" required autocomplete="current-password"></label>
  <label>Password baru (min. 8)<input name="next" [type]="show() ? 'text' : 'password'" [(ngModel)]="next" required minlength="8" autocomplete="new-password"></label>
  <label>Ulangi password baru<input name="again" [type]="show() ? 'text' : 'password'" [(ngModel)]="again" required autocomplete="new-password"></label>
  <label class="check"><input type="checkbox" name="show" [ngModel]="show()" (ngModelChange)="show.set($event)"> Tampilkan password</label>
  @if (again && next !== again) { <small class="error">Password baru belum sama.</small> }
  <button [disabled]="f.invalid || next !== again || busy()">Ganti password</button></form>
<p role="status">{{ msg() }}</p>` })
export class UserProfile {
  user = getAuth().currentUser;
  name = this.user?.displayName ?? ''; current = ''; next = ''; again = '';
  show = signal(false); busy = signal(false); msg = signal('');
  private async run(work: () => Promise<void>, done: string) {
    this.busy.set(true); this.msg.set('Memproses…');
    try { await work(); this.msg.set(done); }
    catch (e: any) {
      this.msg.set(e.code === 'auth/invalid-credential' || e.code === 'auth/wrong-password' ? 'Password saat ini salah.'
        : e.code === 'auth/too-many-requests' ? 'Terlalu banyak percobaan. Coba lagi nanti.' : 'Gagal menyimpan. Coba lagi.');
    }
    this.busy.set(false);
  }
  saveName() { this.run(() => updateProfile(this.user!, { displayName: this.name.trim() }), 'Nama disimpan.'); }
  change() {
    this.run(async () => {
      // Firebase requires proof of the current password before changing it.
      await reauthenticateWithCredential(this.user!, EmailAuthProvider.credential(this.user!.email!, this.current));
      await updatePassword(this.user!, this.next);
      await this.user!.getIdToken(true);
      this.current = this.next = this.again = '';
    }, 'Password berhasil diganti.');
  }
}
