import { ask } from './dialog';
import { Component, inject, Input, OnChanges, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';
import { DatePipe } from '@angular/common';

@Component({ selector: 'comment-box', imports: [FormsModule], template: `
@if (list(); as l) { <h2>Komentar</h2>
  @for (c of l; track $index) { <p><b>{{ c.name }}</b>: {{ c.body }} @if (c.reply) { <br><i>Balasan: {{ c.reply }}</i> }</p> } @empty { <p>Belum ada komentar.</p> }
  <form #f="ngForm" (ngSubmit)="add()"><input name="name" [(ngModel)]="name" required maxlength="60" placeholder="Nama" aria-label="Nama">
  <textarea name="body" [(ngModel)]="body" required maxlength="1000" placeholder="Komentar" aria-label="Komentar"></textarea>
  <button [disabled]="f.invalid">Kirim</button></form><p role="status">{{ msg() }}</p> }` })
export class CommentBox implements OnInit {
  @Input({ required: true }) site = ''; @Input({ required: true }) slug = '';
  private http = inject(HttpClient);
  list = signal<any[] | null>(null); msg = signal(''); name = ''; body = '';
  private get url() { return `${API}/public/sites/${this.site}/comments/${this.slug}`; }
  async ngOnInit() { try { this.list.set((await firstValueFrom(this.http.get<any>(this.url))).data); } catch { this.list.set(null); } }
  async add() {
    try { await firstValueFrom(this.http.post(this.url, { name: this.name, body: this.body })); this.body = ''; this.msg.set('Terkirim, menunggu persetujuan.'); }
    catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal mengirim.'); }
  }
}

@Component({ selector: 'comment-moderation', imports: [FormsModule], template: `
<h2>Komentar</h2>
<select [(ngModel)]="status" (ngModelChange)="load()" aria-label="Filter status"><option value="">Semua</option><option value="pending">Menunggu</option><option value="approved">Disetujui</option><option value="rejected">Ditolak</option><option value="spam">Spam</option></select>
<button (click)="load()">Muat ulang</button><p role="status">{{ msg() }}</p>
@for (c of list(); track c.id) { <div><b>{{ c.name }}</b> di /{{ c.slug }} ({{ c.status }})<p>{{ c.body }}</p>
  <input [(ngModel)]="c.reply" placeholder="Balasan (opsional)" aria-label="Balasan">
  <button (click)="set(c, 'approved')">Setujui</button> <button (click)="set(c, 'rejected')">Tolak</button>
  <button (click)="set(c, 'spam')">Spam</button> <button (click)="remove(c)">Hapus</button></div> } @empty { <p>Tidak ada komentar.</p> }` })
export class CommentModeration implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  list = signal<any[]>([]); msg = signal(''); status = '';
  private get url() { return `${API}/websites/${this.site}/comments`; }
  ngOnChanges() { this.load(); }
  async run(work: () => Promise<unknown>) {
    try { this.msg.set('Memproses…'); await work(); this.msg.set(''); } catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal.'); }
  }
  load() { this.list.set([]); return this.run(async () => this.list.set((await firstValueFrom(this.http.get<any>(`${this.url}?status=${this.status}`))).data)); }
  async set(c: any, status: string) { await this.run(() => firstValueFrom(this.http.put(`${this.url}/${c.id}`, { status, reply: c.reply ?? '' }))); if (!this.msg()) await this.load(); }
  async remove(c: any) { if (!await ask('Hapus komentar ini?')) return; await this.run(() => firstValueFrom(this.http.delete(`${this.url}/${c.id}`))); if (!this.msg()) await this.load(); }
}

const verbs: Record<string, string> = { create: 'menambahkan', update: 'mengubah', delete: 'menghapus', upload: 'mengunggah' };
const things: Record<string, string> = { articles: 'artikel', pages: 'halaman', categories: 'kategori', tags: 'tag', media: 'media', client: 'client', website: 'website', users: 'pengguna' };
const special: Record<string, string> = { 'client.active': 'mengaktifkan client', 'client.inactive': 'menonaktifkan client', 'client.archived': 'mengarsipkan client',
  'client.password': 'mengganti password client', 'client.login.create': 'membuat akun login', 'client.login.delete': 'menghapus akun login' };

@Component({ selector: 'activity-log', imports: [DatePipe], template: `
<div class="card"><h3>Aktivitas terbaru</h3>
@for (a of list(); track a.id) { <div class="log"><b>{{ a.client_name || 'Client tidak ditemukan' }}</b>
  <span>{{ a.actor || 'Pengguna' }} {{ text(a.action) }} @if (a.title) { “{{ a.title }}” }</span>
  <small>{{ a.created_at | date: 'd MMM y, HH:mm' }}</small></div> } @empty { <p>{{ msg() }}</p> }</div>` })
export class ActivityLog implements OnInit {
  private http = inject(HttpClient);
  list = signal<any[]>([]); msg = signal('Memuat…');
  text(action: string) { const [thing, verb] = action.split('.'); return special[action] ?? `${verbs[verb] ?? verb} ${things[thing] ?? thing}`; }
  async ngOnInit() {
    try { this.list.set((await firstValueFrom(this.http.get<any>(`${API}/admin/activity`))).data); this.msg.set('Belum ada aktivitas.'); }
    catch { this.msg.set('Aktivitas gagal dimuat.'); }
  }
}
