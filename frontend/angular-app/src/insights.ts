import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';

@Component({ selector: 'admin-insights', template: `
@if (data(); as d) {
  <div class="cards"><div class="card"><b>{{ d.articles }}</b>Artikel</div><div class="card"><b>{{ d.pages }}</b>Halaman</div>
    <div class="card"><b>{{ d.media }}</b>Media</div><div class="card"><b>{{ ((d.storage || 0) / 1048576).toFixed(1) }} MB</b>Penyimpanan</div></div>
  <div class="card"><h3>Client baru per bulan</h3>
    @for (g of bars(); track g.month) { <div class="bar"><span>{{ g.month }}</span><i [style.width.%]="g.pct"></i><span>{{ g.n }}</span></div> } @empty { <p>Belum ada data.</p> }</div>
  <div class="card"><h3>Aktivitas 7 hari terakhir</h3>
    @for (a of daily(); track a[0]) { <div class="bar"><span>{{ a[0] }}</span><i [style.width.px]="a[1] * 6 > 400 ? 400 : a[1] * 6"></i><span>{{ a[1] }}</span></div> } @empty { <p>Belum ada aktivitas.</p> }</div>
  <div class="card"><h3>Status sistem</h3><p><span class="badge">API aktif</span> {{ d.system.uptime_minutes }} menit · Penyimpanan: {{ d.system.storage_mode }}</p></div>
} @else { <p>{{ msg() }}</p> }` })
export class AdminInsights implements OnInit {
  private http = inject(HttpClient);
  data = signal<any>(null); bars = signal<{ month: string; n: number; pct: number }[]>([]); msg = signal('Memuat statistik…'); daily = signal<[string, number][]>([]);
  async ngOnInit() {
    try {
      const { data } = await firstValueFrom(this.http.get<any>(`${API}/admin/stats`));
      const rows = Object.entries<number>(data.growth).sort().slice(-12), max = Math.max(1, ...rows.map(r => r[1]));
      this.bars.set(rows.map(([month, n]) => ({ month, n, pct: n / max * 70 })));
      this.daily.set(Object.entries<number>(data.daily).sort());
      this.data.set(data);
    } catch { this.msg.set('Statistik gagal dimuat.'); }
  }
}
