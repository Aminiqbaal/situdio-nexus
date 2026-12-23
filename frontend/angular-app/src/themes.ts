import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';
import { ask } from './dialog';

const blank = () => ({ id: '', name: '', color: '#172a52', secondary: '#2751c9', font: 'sans', layout: 'narrow', header_align: 'left', active: true, client_ids: [] as string[] });

@Component({ selector: 'theme-manager', imports: [FormsModule], template: `
<form #f="ngForm" (ngSubmit)="save()" class="card"><h2>{{ m.id ? 'Edit tema' : 'Tambah tema' }}</h2>
  <input name="name" [(ngModel)]="m.name" required maxlength="60" placeholder="Nama tema" aria-label="Nama tema">
  <label>Warna utama <input type="color" name="color" [(ngModel)]="m.color"></label><label>Warna sekunder <input type="color" name="sec" [(ngModel)]="m.secondary"></label>
  <select name="font" [(ngModel)]="m.font" aria-label="Huruf"><option value="sans">Sans</option><option value="serif">Serif</option><option value="mono">Mono</option></select>
  <select name="layout" [(ngModel)]="m.layout" aria-label="Layout"><option value="narrow">Ramping</option><option value="wide">Lebar</option></select>
  <select name="align" [(ngModel)]="m.header_align" aria-label="Header"><option value="left">Header kiri</option><option value="center">Header tengah</option></select>
  <label>Khusus client (kosong = semua)<select multiple name="clients" [(ngModel)]="m.client_ids">@for (c of clients(); track c.id) { <option [value]="c.id">{{ c.organization }}</option> }</select></label>
  <label><input type="checkbox" name="active" [(ngModel)]="m.active"> Aktif</label>
  <button [disabled]="f.invalid">Simpan tema</button><p role="status">{{ msg() }}</p></form>
<div class="cards">@for (t of list(); track t.id) { <div class="card"><div class="swatch" [style.background]="'linear-gradient(90deg,' + t.color + ' 60%,' + t.secondary + ' 60%)'"></div>
  <h3>{{ t.name }}</h3><small>{{ t.active ? 'Aktif' : 'Nonaktif' }}</small><br><button (click)="edit(t)">Edit</button> <button (click)="remove(t)">Hapus</button></div> } @empty { <p>Belum ada tema.</p> }</div>` })
export class ThemeManager implements OnInit {
  private http = inject(HttpClient);
  m = blank(); list = signal<any[]>([]); clients = signal<any[]>([]); msg = signal('');
  async run(work: () => Promise<unknown>) {
    try {
      await work();
      this.list.set((await firstValueFrom(this.http.get<any>(`${API}/admin/themes`))).data); this.msg.set('');
    } catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal.'); }
  }
  ngOnInit() { this.run(async () => this.clients.set((await firstValueFrom(this.http.get<any>(`${API}/admin/clients`))).data)); }
  edit(t: any) { this.m = { ...blank(), ...t, client_ids: t.client_ids ?? [] }; }
  save() {
    const { id, ...body } = this.m;
    this.run(async () => { await firstValueFrom(id ? this.http.put(`${API}/admin/themes/${id}`, body) : this.http.post(`${API}/admin/themes`, body)); this.m = blank(); });
  }
  async remove(t: any) { if (await ask(`Hapus tema ${t.name}?`)) this.run(() => firstValueFrom(this.http.delete(`${API}/admin/themes/${t.id}`))); }
}
