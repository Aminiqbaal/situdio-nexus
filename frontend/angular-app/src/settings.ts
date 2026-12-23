import { Component, EventEmitter, inject, Input, OnChanges, Output, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { FormsModule } from '@angular/forms';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';

const blank = () => ({ tagline: '', description: '', email: '', phone: '', timezone: 'Asia/Jakarta', language: 'id', color: '#172a52', logo: '', footer_text: '', address: '', keywords: '', instagram: '', facebook: '', youtube: '', secondary: '#2751c9', favicon: '', font: 'sans', layout: 'narrow', header_align: 'left', home: '' });
// A line that starts with "-" is a submenu of the line above it.
const toText = (m: any[] | null) => (m ?? []).map(i => `${i.child ? '- ' : ''}${i.label} | ${i.url}`).join('\n');
const toMenu = (t: string) => t.split('\n').map(l => l.trim()).filter(l => l).map(l => {
  const [label, url = ''] = l.replace(/^-\s*/, '').split('|');
  return { label: label.trim(), url: url.trim(), child: l.startsWith('-') };
});

@Component({ selector: 'site-settings', imports: [FormsModule], template: `
<form (ngSubmit)="save()"><h2>Pengaturan website dan menu</h2>
  @if (themes().length) { <label>Pakai tema dari Admin <select name="preset" (change)="apply($event)"><option value="">Pilih tema</option>@for (t of themes(); track $index) { <option [value]="$index">{{ t.name }}</option> }</select></label> }
  <label>Zona waktu <select name="tz" [(ngModel)]="m.timezone">@for (z of zones; track z) { <option>{{ z }}</option> }</select></label>
  <label>Bahasa website <select name="lang" [(ngModel)]="m.language"><option value="id">Indonesia</option><option value="en">English</option></select></label>
  <label>Warna sekunder <input type="color" name="secondary" [(ngModel)]="m.secondary"></label>
  @for (k of fields; track k) { <input [name]="k" [(ngModel)]="m[k]" [placeholder]="labels[k]" [attr.aria-label]="labels[k]"> }
  <label>Warna tema <input type="color" name="color" [(ngModel)]="m.color"></label>
  <label>Logo <input type="file" accept="image/png,image/jpeg,image/webp" (change)="pickLogo($event)"></label>
  <img [src]="m.logo || '/logo.png'" alt="Logo" width="64"> <button type="button" (click)="m.logo = ''">Pakai logo bawaan</button>
  <label>Footer: situdio.id - <input name="footer_text" [(ngModel)]="m.footer_text" maxlength="120" placeholder="Nama Anda"></label>
  <label>Favicon <input type="file" accept="image/png,image/jpeg,image/webp" (change)="pickLogo($event, 'favicon', 64)"></label>
  <select name="font" [(ngModel)]="m.font" aria-label="Huruf"><option value="sans">Huruf sans</option><option value="serif">Huruf serif</option><option value="mono">Huruf mono</option></select>
  <select name="layout" [(ngModel)]="m.layout" aria-label="Layout"><option value="narrow">Layout ramping</option><option value="wide">Layout lebar</option></select>
  <select name="align" [(ngModel)]="m.header_align" aria-label="Header"><option value="left">Header rata kiri</option><option value="center">Header di tengah</option></select>
  <input name="home" [(ngModel)]="m.home" maxlength="100" placeholder="Slug halaman untuk beranda (kosong = daftar konten)" aria-label="Beranda">
  <textarea name="header" [(ngModel)]="header" rows="4" placeholder="Menu header, satu per baris: Beranda | /" aria-label="Menu header"></textarea>
  <textarea name="footer" [(ngModel)]="footer" rows="3" placeholder="Menu footer: Kontak | /kontak" aria-label="Menu footer"></textarea>
  <button [disabled]="!ready()">Simpan pengaturan</button><p role="status">{{ msg() }}</p></form>` })
export class SiteSettings implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  @Output() theme = new EventEmitter<{ color: string; logo: string }>();
  async pickLogo(e: Event, key: 'logo' | 'favicon' = 'logo', size = 256) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    try {
      const img = await createImageBitmap(file), k = Math.min(1, size / Math.max(img.width, img.height));
      const cv = document.createElement('canvas'); cv.width = Math.round(img.width * k) || 1; cv.height = Math.round(img.height * k) || 1;
      cv.getContext('2d')!.drawImage(img, 0, 0, cv.width, cv.height);
      this.m[key] = cv.toDataURL('image/png'); this.msg.set('Gambar siap. Klik Simpan pengaturan.');
    } catch { this.msg.set('File gambar tidak bisa dibaca.'); }
  }
  fields = ['tagline', 'description', 'email', 'phone', 'address', 'keywords', 'instagram', 'facebook', 'youtube'] as const;
  labels = { tagline: 'Tagline', description: 'Deskripsi website', email: 'Email', phone: 'Telepon', address: 'Alamat', keywords: 'Kata kunci SEO, pisahkan dengan koma', instagram: 'Instagram (https://...)', facebook: 'Facebook (https://...)', youtube: 'YouTube (https://...)' };
  zones = ['Asia/Jakarta', 'Asia/Makassar', 'Asia/Jayapura', 'UTC']; themes = signal<any[]>([]);
  apply(e: Event) {
    const t = this.themes()[+(e.target as HTMLSelectElement).value];
    if (!t) return;
    const { color, secondary, font, layout, header_align } = t;
    Object.assign(this.m, { color, secondary, font, layout, header_align }); this.msg.set('Tema diterapkan. Klik Simpan pengaturan.');
  }
  m = blank(); header = ''; footer = ''; msg = signal(''); ready = signal(false);
  private get url() { return `${API}/websites/${this.site}/settings`; }
  async ngOnChanges() {
    const url = this.url;
    this.ready.set(false); this.msg.set('Memuat…'); this.themes.set([]);
    this.http.get<any>(`${API}/websites/${this.site}/themes`).subscribe({ next: r => this.themes.set(r.data), error: () => {} });
    try {
      const { data } = await firstValueFrom(this.http.get<{ data: any }>(url));
      if (url !== this.url) return;
      this.m = { ...blank(), ...data }; this.header = toText(data.header); this.footer = toText(data.footer);
      this.ready.set(true); this.msg.set(''); this.theme.emit(this.m);
    } catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal memuat.'); }
  }
  async save() {
    try {
      await firstValueFrom(this.http.put(this.url, { ...this.m, header: toMenu(this.header), footer: toMenu(this.footer) }));
      this.msg.set('Tersimpan.'); this.theme.emit(this.m);
    } catch (e: any) { this.msg.set(e.error?.error ?? 'Gagal menyimpan.'); }
  }
}
