import { Component, inject, Input, OnChanges, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';
import { ask } from './dialog';

@Component({ selector: 'team-manager', imports: [FormsModule], template: `
<form #f="ngForm" class="card" (ngSubmit)="add()"><h2>Tambah editor</h2><p>Editor bisa mengelola konten, media, dan komentar, tetapi tidak pengaturan atau pengguna.</p>
  <input name="email" type="email" [(ngModel)]="email" required email placeholder="Email" aria-label="Email">
  <input name="password" type="password" [(ngModel)]="password" required minlength="8" autocomplete="new-password" placeholder="Password (min. 8)" aria-label="Password">
  <button [disabled]="f.invalid">Tambah</button><p role="status">{{ msg() }}</p></form>
<div class="scroll"><table><tr><th>Email</th><th>Aksi</th></tr>@for (u of list(); track u.id) { <tr><td>{{ u.email }}</td><td><button (click)="remove(u)">Hapus</button></td></tr> } @empty { <tr><td colspan="2">Belum ada editor.</td></tr> }</table></div>` })
export class TeamManager implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  list = signal<any[]>([]); msg = signal(''); email = ''; password = '';
  private get url() { return `${API}/websites/${this.site}/users`; }
  ngOnChanges() { this.list.set([]); this.run(async () => {}); }
  async run(work: () => Promise<unknown>) {
    try { await work(); this.list.set((await firstValueFrom(this.http.get<any>(this.url))).data); this.msg.set(''); }
    catch (e: any) { this.msg.set(e.error?.error === 'module disabled' ? 'Fitur pengguna dinonaktifkan Admin.' : e.error?.error ?? 'Gagal.'); }
  }
  add() { this.run(async () => { await firstValueFrom(this.http.post(this.url, { email: this.email, password: this.password })); this.email = this.password = ''; }); }
  async remove(u: any) { if (await ask(`Hapus akun ${u.email}?`)) this.run(() => firstValueFrom(this.http.delete(`${this.url}/${u.id}`))); }
}
