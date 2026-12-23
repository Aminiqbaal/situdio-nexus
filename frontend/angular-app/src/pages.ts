import { ask } from './dialog';
import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Router } from '@angular/router';
import { FormsModule } from '@angular/forms';
import { firstValueFrom, Observable } from 'rxjs';
import { API, Auth } from './auth';
import { ContentManager } from './content';
import { Shell } from './shell';
import { AdminInsights } from './insights';
import { ThemeManager } from './themes';
import { ClientDetail, SiteOverview } from './overview';
import { TeamManager } from './team';
import { UserProfile } from './profile';
import { ClientPresence, OnlineBadge } from './presence';
import { MediaLibrary } from './media';
import { SiteSettings } from './settings';
import { ActivityLog, CommentModeration } from './comments';

abstract class Page {
  protected http = inject(HttpClient);
  private auth = inject(Auth); private router = inject(Router);
  msg = signal(''); busy = signal(false);
  get<T>(path: string) { return firstValueFrom(this.http.get<{ data: T }>(API + path)).then(r => r.data); }
  async run(work: () => Promise<unknown>, done = '') {
    this.busy.set(true); this.msg.set('Memproses…');
    try { await work(); this.msg.set(done); }
    catch (e: any) { this.msg.set(e.error?.error ?? 'Permintaan gagal. Periksa koneksi ke API.'); }
    this.busy.set(false);
  }
  send(req: Observable<unknown>) { return firstValueFrom(req); }
  async logout() { await this.auth.logout(); await this.router.navigateByUrl('/login'); }
}

@Component({ selector: 'admin-page', imports: [FormsModule, ActivityLog, AdminInsights, ThemeManager, ClientDetail, UserProfile, OnlineBadge, Shell], template: `
<app-shell title="Situdio Nexus" [items]="menu" [(active)]="view" (logout)="logout()">
<online-badge />
<p role="status">{{ msg() }}</p>
@if (view === 'home') {
  <div class="cards">@for (c of cards; track c[0]) { <div class="card"><b>{{ stats()[c[0]] }}</b>{{ c[1] }}</div> }</div><admin-insights /><activity-log />
} @else if (view === 'profile') { <user-profile />
} @else if (view === 'themes') { <theme-manager />
} @else {
@if (!showForm) { <button class="add" (click)="showForm = true">+ Tambah client</button> } @else {
<form #cf="ngForm" class="grid2" (ngSubmit)="saveClient()"><h2>{{ editId ? 'Edit client' : 'Tambah client' }}</h2>
  <input name="org" [(ngModel)]="org" required maxlength="120" placeholder="Nama organisasi" aria-label="Nama organisasi">
  <input name="email" [(ngModel)]="email" required email type="email" placeholder="Email login" aria-label="Email">
  <input name="contact" [(ngModel)]="contact" maxlength="80" placeholder="Nama kontak" aria-label="Nama kontak">
  <input name="phone" [(ngModel)]="phone" maxlength="30" type="tel" placeholder="Nomor telepon" aria-label="Telepon">
  <input name="address" [(ngModel)]="address" maxlength="300" placeholder="Alamat" aria-label="Alamat">
  @if (!editId) { <input name="pw" [(ngModel)]="password" required minlength="8" maxlength="72" type="password" autocomplete="new-password" placeholder="Password (min. 8)" aria-label="Password"> }
  <select name="plan" [(ngModel)]="plan" aria-label="Paket"><option value="">Tanpa paket</option><option value="basic">Basic</option><option value="pro">Pro</option><option value="enterprise">Enterprise</option></select>
  <input name="quota" [(ngModel)]="quota" type="number" min="0" max="100000" placeholder="Batas storage MB (0 = bebas)" aria-label="Batas storage MB">
  <button [disabled]="cf.invalid || busy()">Simpan client</button><button type="button" class="ghost" (click)="closeForm()">Batal</button></form> }
<form class="row" (ngSubmit)="search()"><input name="q" [(ngModel)]="q" placeholder="Cari awalan nama" aria-label="Cari">
  <select name="status" [(ngModel)]="status" aria-label="Status"><option value="">Semua status</option><option value="active">Aktif</option><option value="inactive">Nonaktif</option><option value="archived">Arsip</option></select>
  <select name="sort" [(ngModel)]="sort" aria-label="Urutkan"><option value="">Nama A-Z</option><option value="desc">Nama Z-A</option></select><button>Cari</button></form>
<div class="scroll"><table><tr><th>Client</th><th>Email</th><th>Status</th><th>Modul</th><th>Aksi</th></tr>
@for (c of clients(); track c.id) { <tr><td><b>{{ c.organization }}</b><br><small>{{ c.contact_name }} {{ c.phone }}<br>{{ c.address }}</small></td><td>{{ c.email }}</td><td><span class="badge" [class.off]="c.status !== 'active'">{{ c.status }}</span><br><small>{{ c.plan }} {{ c.quota_mb ? c.quota_mb + ' MB' : '' }}</small></td>
  <td><details><summary>Atur</summary>@for (m of modules; track m) { <label><input type="checkbox" [checked]="!c.disabled_modules?.includes(m)" (change)="toggle(c, m)"> {{ m }}</label> }</details></td>
  <td><button (click)="edit(c)">Edit</button> <button (click)="open(c)">Akun & website</button>
  <button (click)="setStatus(c, c.status === 'active' ? 'inactive' : 'active')">{{ c.status === 'active' ? 'Nonaktifkan' : 'Aktifkan' }}</button>
  <button (click)="setStatus(c, 'archived')">Arsipkan</button></td></tr> } @empty { <tr><td colspan="5">Tidak ada client.</td></tr> }</table></div>
@if (more()) { <button (click)="next()">Muat lagi</button> }
@if (selected(); as s) {
  <client-detail [client]="s" />
  <form #pf="ngForm" (ngSubmit)="setPassword()"><h2>Akun login {{ s.organization }}</h2>
  <p>{{ login() ? 'Login: ' + login() : 'Belum punya akun login.' }}</p>
  <input name="newpw" [(ngModel)]="newPassword" required minlength="8" maxlength="72" type="password" autocomplete="new-password" placeholder="Password baru" aria-label="Password baru">
  <button [disabled]="pf.invalid || busy()">{{ login() ? 'Ganti password' : 'Buat akun' }}</button>
  @if (login()) { <button type="button" (click)="removeLogin()">Hapus akun login</button> }</form>
  <form #wf="ngForm" (ngSubmit)="addSite()"><h2>Website</h2>
  @for (w of sites(); track w.id) { <div>{{ w.name }}: <a [href]="'/' + w.path" target="_blank">{{ origin }}/{{ w.path }}</a> <button type="button" (click)="removeSite(w)">Hapus</button> <button type="button" (click)="template(w)">Isi template profil</button></div> } @empty { <p>Belum ada website.</p> }
  <input name="name" [(ngModel)]="name" required maxlength="120" placeholder="Nama website" aria-label="Nama website">
  <input name="domain" [(ngModel)]="domain" placeholder="Domain sendiri (opsional)" aria-label="Domain">
  <button [disabled]="wf.invalid || busy()">Tambah website</button></form> } }
</app-shell>` })
export class AdminPage extends Page implements OnInit {
  menu = [['home', '📊 Dashboard'], ['clients', '👥 Client'], ['themes', '🎨 Tema'], ['profile', '👤 Profil']]; view = 'home';
  cards = [['clients', 'Client'], ['active', 'Aktif'], ['inactive', 'Nonaktif'], ['websites', 'Website']];
  modules = ['articles', 'pages', 'categories', 'tags', 'settings', 'comments', 'media', 'users'];
  stats = signal<any>({}); clients = signal<any[]>([]); sites = signal<any[]>([]); selected = signal<any>(null); more = signal(false); login = signal('');
  sort = ''; showForm = false; plan = ''; quota = 0;
  closeForm() { this.showForm = false; this.editId = this.org = this.email = this.password = this.contact = this.phone = this.address = this.plan = ''; this.quota = 0; }
  contact = ''; phone = ''; address = '';
  org = ''; email = ''; password = ''; newPassword = ''; editId = ''; q = ''; status = ''; name = ''; domain = ''; origin = location.origin;
  private filter = '';
  ngOnInit() { this.run(() => this.reload()); }
  async reload() { this.stats.set(await this.get('/admin/dashboard')); await this.page(false); }
  async page(append: boolean) {
    const last = append ? this.clients().at(-1)?.name_lower ?? '' : '';
    const list = await this.get<any[]>(`/admin/clients?${this.filter}&after=${encodeURIComponent(last)}`);
    this.clients.set(append ? [...this.clients(), ...list] : list); this.more.set(list.length === 10);
  }
  search() { this.filter = new URLSearchParams({ q: this.q, status: this.status, sort: this.sort }).toString(); this.run(() => this.page(false)); }
  next() { this.run(() => this.page(true)); }
  edit(c: any) { this.editId = c.id; this.org = c.organization; this.email = c.email; this.contact = c.contact_name ?? ''; this.phone = c.phone ?? ''; this.address = c.address ?? ''; this.plan = c.plan ?? ''; this.quota = c.quota_mb ?? 0; this.showForm = true; }
  private account(id: string) { return `${API}/admin/clients/${id}/login`; }
  saveClient() {
    const body = { organization: this.org, email: this.email, contact_name: this.contact, phone: this.phone, address: this.address, plan: this.plan, quota_mb: Number(this.quota) || 0 }, password = this.password;
    this.run(async () => {
      if (this.editId) await this.send(this.http.put(`${API}/admin/clients/${this.editId}`, body));
      else {
        const r: any = await this.send(this.http.post(`${API}/admin/clients`, body));
        try { await this.send(this.http.put(this.account(r.data.id), { password })); }
        catch (e: any) { await this.reload(); throw { error: { error: 'Client tersimpan, tetapi akun gagal dibuat: ' + (e.error?.error ?? 'coba lagi') } }; }
      }
      this.closeForm(); await this.reload();
    }, 'Client disimpan.');
  }
  async setStatus(c: any, status: string) {
    if (status === 'archived' && !confirm(`Arsipkan ${c.organization}?`)) return;
    this.run(async () => { await this.send(this.http.put(`${API}/admin/clients/${c.id}/status`, { status })); await this.reload(); }, 'Status diubah.');
  }
  toggle(c: any, m: string) {
    const off: string[] = c.disabled_modules ?? [];
    const disabled = off.includes(m) ? off.filter(x => x !== m) : [...off, m];
    this.run(async () => { await this.send(this.http.put(`${API}/admin/clients/${c.id}/modules`, { disabled })); await this.page(false); }, 'Modul diperbarui.');
  }
  open(c: any) {
    this.selected.set(c); this.sites.set([]); this.login.set(''); this.newPassword = '';
    this.run(async () => {
      this.login.set((await this.get<any>(`/admin/clients/${c.id}/login`)).email);
      this.sites.set(await this.get(`/websites?client_id=${c.id}`));
    });
  }
  setPassword() {
    const c = this.selected();
    this.run(async () => { await this.send(this.http.put(this.account(c.id), { password: this.newPassword })); this.newPassword = ''; this.login.set((await this.get<any>(`/admin/clients/${c.id}/login`)).email); }, 'Password disimpan.');
  }
  async removeLogin() {
    const c = this.selected();
    if (!await ask(`Hapus akun login ${c.organization}?`)) return;
    this.run(async () => { await this.send(this.http.delete(this.account(c.id))); this.login.set(''); }, 'Akun dihapus.');
  }
  template(w: any) { this.run(() => this.send(this.http.post(`${API}/admin/websites/${w.id}/template`, {})), 'Halaman awal dibuat.'); }
  async removeSite(w: any) {
    if (!await ask(`Hapus website ${w.name}?`)) return;
    const c = this.selected();
    this.run(async () => { await this.send(this.http.delete(`${API}/admin/websites/${w.id}`)); this.sites.set(await this.get(`/websites?client_id=${c.id}`)); await this.reload(); }, 'Website dihapus.');
  }
  addSite() {
    const c = this.selected();
    this.run(async () => {
      await this.send(this.http.post(`${API}/admin/websites`, { client_id: c.id, name: this.name, domain: this.domain }));
      this.name = this.domain = ''; this.sites.set(await this.get(`/websites?client_id=${c.id}`)); await this.reload();
    }, 'Website ditambahkan.');
  }
}

@Component({ selector: 'client-page', imports: [FormsModule, ContentManager, SiteSettings, CommentModeration, MediaLibrary, SiteOverview, TeamManager, UserProfile, ClientPresence, Shell], template: `
<app-shell [title]="current()?.name ?? 'Dashboard Client'" [items]="menu" [(active)]="view" [logo]="look().logo" [color]="look().color" [footer]="look().footer_text" (logout)="logout()">
<client-presence />
<p role="status">{{ msg() }}</p>
@if (view === 'profile') { <user-profile /> }
@if (sites().length) {
  <select [hidden]="view === 'profile'" [ngModel]="id" (ngModelChange)="pick($event)" aria-label="Pilih website">@for (w of sites(); track w.id) { <option [value]="w.id">{{ w.name }} (/{{ w.path }})</option> }</select>
  <div [hidden]="view !== 'content'"><site-overview [site]="id" /><content-manager [site]="id" /></div>
  <div [hidden]="view !== 'media'"><media-library [site]="id" /></div>
  @if (view === 'team') { <team-manager [site]="id" /> }
  <div [hidden]="view !== 'comments'"><comment-moderation [site]="id" /></div>
  <div [hidden]="view !== 'settings'">
    <form (ngSubmit)="save()"><input name="name" [(ngModel)]="name" required maxlength="120" aria-label="Nama website"><button [disabled]="!name || busy()">Simpan nama website</button></form>
    <site-settings [site]="id" (theme)="setLook($event)" /></div>
} @else { <p>Belum ada website. Hubungi Admin.</p> }
</app-shell>` })
export class ClientPage extends Page implements OnInit {
  menu = [['content', '📝 Dashboard & Konten'], ['media', '🖼️ Media'], ['comments', '💬 Komentar'], ['settings', '⚙️ Tampilan & Pengaturan'], ['team', '🧑‍🤝‍🧑 Pengguna'], ['profile', '👤 Profil']]; view = 'content';
  sites = signal<any[]>([]); look = signal<any>({}); id = ''; name = '';
  current() { return this.sites().find(w => w.id === this.id); }
  override async logout() {
    await this.send(this.http.delete(`${API}/presence`)).catch(() => {});
    await super.logout();
  }
  setLook(m: any) { this.look.set({ ...m }); }
  ngOnInit() { this.run(async () => { await this.load(); await this.limitMenu(); }); }
  private async limitMenu() {
    // Editors do not see owner-only menus. The API enforces the same rule.
    if ((await this.get<any>('/auth/me')).permission === 'editor') this.menu = this.menu.filter(m => m[0] !== 'settings' && m[0] !== 'team');
  }
  async load() { const list = await this.get<any[]>('/websites'); this.sites.set(list); this.pick(this.id || list[0]?.id); }
  pick(id: string) { if (id !== this.id) this.look.set({}); this.id = id; this.name = this.current()?.name ?? ''; }
  save() { this.run(async () => { await this.send(this.http.put(`${API}/websites/${this.id}`, { name: this.name })); await this.load(); }, 'Nama disimpan.'); }
}
