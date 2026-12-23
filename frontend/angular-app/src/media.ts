import { ask, askText } from './dialog';
import { Component, inject, Input, OnChanges, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';

@Component({ selector: 'media-library', imports: [FormsModule], template: `
<h2>Media Library</h2>
<label>Unggah (maks. 5 MB) <input type="file" accept="image/*,application/pdf,video/mp4" (change)="upload($event)"></label>
<input [(ngModel)]="q" placeholder="Cari nama file" aria-label="Cari">
<select [(ngModel)]="type" aria-label="Tipe"><option value="">Semua tipe</option><option value="image/">Gambar</option><option value="application/">Dokumen</option><option value="video/">Video</option></select>
<select [(ngModel)]="folder" aria-label="Folder"><option value="">Semua folder</option>@for (f of folders(); track f) { <option>{{ f }}</option> }</select>
<select [(ngModel)]="sort" aria-label="Urutkan"><option value="new">Terbaru</option><option value="name">Nama A-Z</option><option value="size">Terbesar</option></select>
<button (click)="load()">Muat ulang</button><p role="status">{{ msg() }}</p>
<div class="cards">@for (m of shown(); track m.id) { <div class="card">
  @if (m.type.startsWith('image/')) { <img [src]="src(m.id)" [alt]="m.name" style="width:100%;height:8rem;object-fit:cover"> } @else { <a [href]="src(m.id)" target="_blank">Buka file</a> }
  <p>{{ m.name }}<br><small>{{ (m.size / 1024).toFixed(0) }} KB · {{ m.created_at.slice(0, 10) }}</small></p>
  <button (click)="copy(m.id)">Salin URL</button> <button (click)="rename(m)">Ubah nama</button> <button (click)="move(m)">{{ m.folder || 'Folder' }}</button> <button (click)="remove(m)">Hapus</button></div> } @empty { <p>Belum ada media.</p> }</div>` })
export class MediaLibrary implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  list = signal<any[]>([]); msg = signal(''); q = ''; type = ''; folder = ''; sort = 'new';
  folders() { return [...new Set(this.list().map(m => m.folder).filter(Boolean))].sort(); }
  private get url() { return `${API}/websites/${this.site}/media`; }
  src(id: string) { return `${API}/public/media/${id}`; }
  shown() {
    const out = this.list().filter(m => m.type.startsWith(this.type) && (!this.folder || m.folder === this.folder) && m.name.toLowerCase().includes(this.q.toLowerCase()));
    return this.sort === 'new' ? out : out.sort((a, b) => this.sort === 'name' ? a.name.localeCompare(b.name) : b.size - a.size);
  }
  async move(m: any) {
    const folder = await askText('Nama folder (kosong = tanpa folder)', m.folder ?? '');
    if (folder !== null) this.run(() => firstValueFrom(this.http.put(`${this.url}/${m.id}`, { name: m.name, folder: folder.trim() })));
  }
  ngOnChanges() { this.list.set([]); this.load(); }
  async run(work: () => Promise<unknown>) {
    this.msg.set('Memproses…');
    try { await work(); this.list.set((await firstValueFrom(this.http.get<any>(this.url))).data); this.msg.set(''); }
    catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal.'); }
  }
  load() { this.run(async () => {}); }
  upload(e: Event) {
    const input = e.target as HTMLInputElement, file = input.files?.[0];
    if (!file) return;
    const body = new FormData(); body.append('file', file);
    this.run(async () => { await firstValueFrom(this.http.post(this.url, body)); input.value = ''; });
  }
  async copy(id: string) { await navigator.clipboard.writeText(this.src(id)); this.msg.set('URL disalin.'); }
  async rename(m: any) { const name = (await askText('Nama baru', m.name))?.trim(); if (name) this.run(() => firstValueFrom(this.http.put(`${this.url}/${m.id}`, { name, folder: m.folder ?? '' }))); }
  async remove(m: any) { if (await ask(`Hapus ${m.name}? Konten yang memakainya akan kehilangan file ini.`)) this.run(() => firstValueFrom(this.http.delete(`${this.url}/${m.id}`))); }
}
