import { Component, inject, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { createUserWithEmailAndPassword, getAuth, sendEmailVerification, signInWithEmailAndPassword } from 'firebase/auth';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';

const ADMIN_EMAIL = 'aminiqbaal@outlook.com'; // the API enforces this; here it only guides the user

@Component({ selector: 'register-page', imports: [FormsModule], template: `
<header><strong>Registrasi Admin</strong></header>
<main><form #f="ngForm" (ngSubmit)="register()">
  <input name="email" type="email" [(ngModel)]="email" required aria-label="Email">
  <input name="password" type="password" [(ngModel)]="password" required minlength="8" placeholder="Password (min. 8)" aria-label="Password">
  <button [disabled]="f.invalid || busy()">1. Daftar dan kirim verifikasi</button>
  <button type="button" [disabled]="busy()" (click)="activate()">2. Saya sudah verifikasi email</button>
</form><p role="status">{{ msg() }}</p><p><a href="/login">Kembali ke login</a></p></main>` })
export class RegisterPage {
  private http = inject(HttpClient); private router = inject(Router);
  email = ADMIN_EMAIL; password = ''; msg = signal(''); busy = signal(false);
  private async run(work: () => Promise<void>) {
    this.busy.set(true); this.msg.set('Memproses…');
    try { await work(); }
    catch (e: any) { this.msg.set(e.error?.error ?? e.code ?? 'Gagal.'); }
    this.busy.set(false);
  }
  register() {
    this.run(async () => {
      if (this.email.trim().toLowerCase() !== ADMIN_EMAIL) { this.msg.set('Email ini tidak diizinkan mendaftar.'); return; }
      const auth = getAuth();
      const cred = await createUserWithEmailAndPassword(auth, this.email, this.password).catch(e => {
        if (e.code !== 'auth/email-already-in-use') throw e;
        return signInWithEmailAndPassword(auth, this.email, this.password);
      });
      if (!cred.user.emailVerified) await sendEmailVerification(cred.user);
      this.msg.set('Cek inbox atau folder Junk, klik tautan verifikasi, lalu tekan tombol 2.');
    });
  }
  activate() {
    this.run(async () => {
      const user = getAuth().currentUser;
      if (!user) { this.msg.set('Tekan tombol 1 dulu untuk masuk.'); return; }
      await user.reload();
      const token = await user.getIdToken(true);
      await firstValueFrom(this.http.post(`${API}/auth/register-admin`, {}, { headers: { Authorization: `Bearer ${token}` } }));
      await this.router.navigateByUrl('/admin');
    });
  }
}
