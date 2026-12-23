import { Component, inject, Input, OnChanges, OnInit, signal } from '@angular/core';
import { DatePipe } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';

const verbs: Record<string, string> = { create: 'Menambah', update: 'Mengubah', delete: 'Menghapus', upload: 'Mengunggah' };
const things: Record<string, string> = { articles: 'artikel', pages: 'halaman', categories: 'kategori', tags: 'tag', media: 'media', website: 'website', users: 'pengguna' };

@Component({ selector: 'site-overview', imports: [DatePipe], template: `
@if (d(); as o) {
<div class="cards">
  <div class="card"><h3>Info website</h3><p><a [href]="'/' + o.path" target="_blank">Lihat website ↗</a></p><small>/{{ o.path }} {{ o.domain }}<br>Dibuat {{ o.created_at | date: 'd MMM y' }}</small></div>
  <div class="card"><h3>Aktivitas 7 hari</h3>@for (a of days(); track a[0]) { <div class="bar"><span>{{ a[0].slice(5) }}</span><i [style.width.px]="a[1] > 30 ? 150 : a[1] * 5"></i><span>{{ a[1] }}</span></div> } @empty { <p>Belum ada.</p> }</div>
  <div class="card"><h3>Terbaru</h3>@for (a of o.recent; track $index) { <p>{{ text(a.action) }} {{ a.title }}<br><small>{{ a.at | date: 'd MMM, HH:mm' }}</small></p> } @empty { <p>Belum ada.</p> }</div>
</div> } @else { <p>{{ msg() }}</p> }` })
export class SiteOverview implements OnChanges {
  @Input({ required: true }) site = '';
  private http = inject(HttpClient);
  d = signal<any>(null); days = signal<[string, number][]>([]); msg = signal('');
  text(action: string) { const [t, v] = action.split('.'); return `${verbs[v] ?? v} ${things[t] ?? t}`; }
  async ngOnChanges() {
    this.d.set(null); this.msg.set('Memuat ringkasan…');
    try {
      const { data } = await firstValueFrom(this.http.get<any>(`${API}/websites/${this.site}/overview`));
      this.days.set(Object.entries<number>(data.daily).sort()); this.d.set(data);
    } catch { this.msg.set('Ringkasan gagal dimuat.'); }
  }
}

@Component({ selector: 'client-detail', template: `
<div class="card"><h2>Detail {{ client.organization }}</h2>
  <img [src]="logo() || '/logo.png'" alt="Logo client" width="72">
  <label>Ganti logo (PNG/JPG, maks. 100 KB) <input type="file" accept="image/png,image/jpeg,image/webp" (change)="upload($event)"></label>
  <p>{{ client.email }} · {{ client.contact_name }} {{ client.phone }}<br>{{ client.address }}</p>
  @if (d(); as x) { <p>{{ x.websites }} website · {{ x.articles }} artikel · {{ x.pages }} halaman · {{ x.media }} media · {{ ((x.storage || 0) / 1048576).toFixed(1) }} MB{{ client.quota_mb ? ' dari ' + client.quota_mb + ' MB' : '' }}</p> }
  <p>{{ msg() }}</p></div>` })
export class ClientDetail implements OnInit, OnChanges {
  @Input({ required: true }) client: any;
  private http = inject(HttpClient);
  d = signal<any>(null); logo = signal(''); msg = signal('');
  private get url() { return `${API}/admin/clients/${this.client.id}`; }
  ngOnInit() {}
  async ngOnChanges() {
    this.d.set(null); this.msg.set(''); this.logo.set(this.client.logo ?? '');
    try { this.d.set((await firstValueFrom(this.http.get<any>(`${this.url}/detail`))).data); } catch { this.msg.set('Detail gagal dimuat.'); }
  }
  upload(e: Event) {
    const file = (e.target as HTMLInputElement).files?.[0];
    if (!file) return;
    if (file.size > 100_000) { this.msg.set('Logo maksimal 100 KB.'); return; }
    const reader = new FileReader();
    reader.onload = async () => {
      try { await firstValueFrom(this.http.put(`${this.url}/logo`, { logo: reader.result })); this.logo.set(this.client.logo = reader.result as string); this.msg.set('Logo disimpan.'); }
      catch { this.msg.set('Logo gagal disimpan.'); }
    };
    reader.readAsDataURL(file);
  }
}
