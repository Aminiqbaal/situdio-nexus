import { ask } from './dialog';
import { Component, inject, Input, OnChanges, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { API } from './auth';
import { RichEditor } from './editor';

const blank = () => ({ id: '', title: '', content: '', status: 'draft', publish_at: '', featured: false, category_id: '', tag_ids: [] as string[], parent_id: '', featured_image: '', author: '', template: 'default', seo_title: '', seo_description: '' });

@Component({ selector: 'content-manager', imports: [FormsModule, RichEditor], template: `
<div class="cards">@for (c of cards; track c[0]) { <div class="card"><b>{{ stats()[c[0]] }}</b>{{ c[1] }}</div> }</div>
<nav>@for (t of tabs; track t[0]) { <button [disabled]="kind === t[0]" (click)="open(t[0])">{{ t[1] }}</button> }</nav>
<p role="status">{{ msg() }}</p>
<form class="row" (ngSubmit)="filter()"><input name="q" [(ngModel)]="q" placeholder="Cari judul" aria-label="Cari">
  <select name="fs" [(ngModel)]="state" aria-label="Status"><option value="">Semua status</option><option value="draft">Draft</option><option value="published">Terbit</option><option value="scheduled">Terjadwal</option></select>
  <select name="so" [(ngModel)]="sort" aria-label="Urutkan"><option value="">Terbaru</option><option value="oldest">Terlama</option><option value="title">Judul A-Z</option></select><button>Terapkan</button></form>
<form #f="ngForm" (ngSubmit)="save()">
  <input name="title" [(ngModel)]="m.title" required maxlength="160" placeholder="Judul atau nama" aria-label="Judul">
  @if (kind === 'articles' || kind === 'pages') { <rich-editor [(value)]="m.content" [upload]="uploadImage" /> }
  @else { <textarea name="content" [(ngModel)]="m.content" rows="3" placeholder="Deskripsi" aria-label="Deskripsi"></textarea> }
  @if (kind === 'categories') { <select name="cimg" [(ngModel)]="m.featured_image" aria-label="Gambar kategori"><option value="">Tanpa gambar</option>@for (g of images(); track g.id) { <option [value]="g.id">{{ g.name }}</option> }</select> }
  @if (kind === 'categories') { <select name="parent" [(ngModel)]="m.parent_id" aria-label="Induk"><option value="">Tanpa induk</option>@for (c of cats(); track c.id) { <option [value]="c.id">{{ c.title }}</option> }</select> }
  @if (kind === 'articles' || kind === 'pages') {
    <select name="status" [(ngModel)]="m.status" aria-label="Status"><option value="draft">Draft</option><option value="published">Terbit</option><option value="scheduled">Terjadwal</option></select>
    @if (m.status === 'scheduled') { <input name="at" type="datetime-local" [(ngModel)]="m.publish_at" required aria-label="Waktu terbit"> }
    <input name="author" [(ngModel)]="m.author" maxlength="80" placeholder="Nama penulis" aria-label="Penulis">
    <select name="img" [(ngModel)]="m.featured_image" aria-label="Gambar unggulan"><option value="">Tanpa gambar unggulan</option>@for (g of images(); track g.id) { <option [value]="g.id">{{ g.name }}</option> }</select>
    <button type="button" (click)="loadImages()">Muat ulang daftar gambar</button>
    @if (kind === 'pages') { <select name="tpl" [(ngModel)]="m.template" aria-label="Template"><option value="default">Template standar</option><option value="wide">Lebar penuh</option><option value="plain">Tanpa judul</option></select> }
    <input name="seot" [(ngModel)]="m.seo_title" maxlength="160" placeholder="SEO title" aria-label="SEO title">
    <input name="seod" [(ngModel)]="m.seo_description" maxlength="320" placeholder="SEO description" aria-label="SEO description"> }
  @if (kind === 'articles') {
    <select name="cat" [(ngModel)]="m.category_id" aria-label="Kategori"><option value="">Tanpa kategori</option>@for (c of cats(); track c.id) { <option [value]="c.id">{{ c.title }}</option> }</select>
    <select name="tags" multiple [(ngModel)]="m.tag_ids" aria-label="Tag">@for (t of tags(); track t.id) { <option [value]="t.id">{{ t.title }}</option> }</select>
    <label><input type="checkbox" name="featured" [(ngModel)]="m.featured"> Artikel unggulan</label> }
  <button [disabled]="f.invalid || busy()">{{ m.id ? 'Simpan perubahan' : 'Tambah' }}</button>
  <button type="button" (click)="reset()">Bersihkan</button>
</form>
<div class="scroll"><table><tr><th>Judul</th><th>Alamat</th><th>Status</th><th>Aksi</th></tr>
@for (i of items(); track i.id) { <tr><td>{{ i.title }}</td><td>/{{ i.slug }}</td><td>{{ kind === 'articles' || kind === 'pages' ? i.status : '-' }}</td>
  <td><button (click)="edit(i)">Edit</button> <button (click)="remove(i)">Hapus</button></td></tr> } @empty { <tr><td colspan="4">Belum ada data.</td></tr> }</table></div>
@if (more()) { <button (click)="next()">Muat lagi</button> }` })
export class ContentManager implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  cards = [['articles', 'Artikel'], ['published', 'Terbit'], ['draft', 'Draft'], ['pages', 'Halaman'], ['categories', 'Kategori'], ['tags', 'Tag'], ['media', 'Media'], ['comments', 'Komentar']];
  tabs = [['articles', 'Artikel'], ['pages', 'Halaman'], ['categories', 'Kategori'], ['tags', 'Tag']];
  kind = 'articles'; m = blank();
  items = signal<any[]>([]); cats = signal<any[]>([]); tags = signal<any[]>([]); stats = signal<any>({});
  msg = signal(''); busy = signal(false); more = signal(false);
  private url(path: string) { return `${API}/websites/${this.site}/${path}`; }
  private async send<T = any>(r: Observable<any>): Promise<T> { return (await firstValueFrom(r)).data; }
  private get(path: string) { return this.send<any>(this.http.get(this.url(path))); }
  async run(work: () => Promise<unknown>, done = '') {
    this.busy.set(true); this.msg.set('Memproses…');
    try { await work(); this.msg.set(done); }
    catch (e: any) { this.msg.set(e.error?.error ?? 'Permintaan gagal.'); }
    this.busy.set(false);
  }
  ngOnChanges() { this.open(this.kind); }
  open(kind: string) { this.kind = kind; this.reset(); this.items.set([]); this.run(() => this.load()); }
  reset() { this.m = blank(); }
  images = signal<any[]>([]);
  uploadImage = async (file: Blob, name: string) => {
    const body = new FormData(); body.append('file', file, name);
    try {
      const { id } = await this.send<{ id: string }>(this.http.post(this.url('media'), body));
      await this.loadImages();
      return `${API}/public/media/${id}`;
    } catch (e: any) { throw { message: e.error?.error ?? 'Unggah gagal', remove: true }; }
  };
  async loadImages() { try { this.images.set((await this.get('media')).filter((m: any) => m.type.startsWith('image/'))); } catch { this.images.set([]); } }
  q = ''; state = ''; sort = ''; private page = 0;
  private query() { return new URLSearchParams({ q: this.q, status: this.state, sort: this.sort }).toString(); }
  filter() { this.run(() => this.load()); }
  async load() {
    await this.loadImages();
    const kind = this.kind; this.page = 0; const list = await this.get(`content/${kind}?${this.query()}`);
    if (kind !== this.kind) return;
    this.items.set(list); this.more.set(list.length === 10 && (kind === 'articles' || kind === 'pages'));
    this.cats.set(await this.get('content/categories')); this.tags.set(await this.get('content/tags'));
    this.stats.set(await this.get('dashboard'));
  }
  next() { this.run(async () => { const list = await this.get(`content/${this.kind}?${this.query()}&page=${++this.page}`); this.items.update(a => [...a, ...list]); this.more.set(list.length === 10); }); }
  edit(i: any) {
    const d = i.publish_at ? new Date(i.publish_at) : null;
    this.m = { ...blank(), ...i, tag_ids: i.tag_ids ?? [], publish_at: d ? new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16) : '' };
  }
  save() {
    const { id, publish_at, ...rest } = this.m;
    const body = { ...rest, publish_at: publish_at ? new Date(publish_at).toISOString() : null };
    this.run(async () => {
      await this.send(id ? this.http.put(this.url(`content/${this.kind}/${id}`), body) : this.http.post(this.url(`content/${this.kind}`), body));
      this.reset(); await this.load();
    }, 'Tersimpan.');
  }
  async remove(i: any) {
    if (!await ask(`Hapus "${i.title}"?`)) return;
    this.run(async () => { await this.send(this.http.delete(this.url(`content/${this.kind}/${i.id}`))); this.reset(); await this.load(); }, 'Dihapus.');
  }
}
