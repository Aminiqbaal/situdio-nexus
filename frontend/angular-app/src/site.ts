import { Component, inject, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { Meta, Title } from '@angular/platform-browser';
import { firstValueFrom } from 'rxjs';
import { API } from './auth';
import { textOn } from './shell';
import { CommentBox } from './comments';

@Component({ selector: 'site-page', imports: [CommentBox], template: `
@if (site(); as s) {
<div [style.fontFamily]="font()" [style.--primary]="s.settings.color || '#172a52'" [style.--on-primary]="textOn(s.settings.color || '#172a52')" [style.--secondary]="s.settings.secondary || '#2751c9'">
  <header class="top" [class.center]="s.settings.header_align === 'center'">
    <a class="brand" [href]="'/' + s.path"><img [src]="s.settings.logo || '/logo.png'" alt=""><span>{{ s.name }}</span></a>
    <nav>@for (g of menu(); track $index) { <span class="item"><a [href]="link(g.url)">{{ g.label }}</a>
      @if (g.children.length) { <span class="sub">@for (c of g.children; track $index) { <a [href]="link(c.url)">{{ c.label }}</a> }</span> } </span> }</nav></header>
  @if (!item()) { <div class="hero"><h1>{{ s.name }}</h1><p>{{ s.settings.tagline }}</p></div> }
  <main [style.maxWidth]="s.settings.layout === 'wide' ? '72rem' : '56rem'">
    @if (item(); as i) { @if (isDetail) { <button class="back" type="button" (click)="back()">{{ tr('← Kembali') }}</button> }
      <article class="card" [class.wide]="i.template === 'wide'">@if (i.template !== 'plain') { <h1>{{ i.title }}</h1> }
      <small>@if (i.author) { {{ tr('Oleh') }} {{ i.author }} · } {{ day(i.publish_at) }}</small>
      @if (i.featured_image) { <img class="cover" [src]="media(i.featured_image)" [alt]="i.title"> }
      <div class="body" [innerHTML]="i.content"></div>
      @if (s.categories?.[i.category_id]) { <p>📁 {{ s.categories[i.category_id] }}</p> }
      @for (t of i.tag_ids; track t) { @if (s.tags?.[t]) { <small>#{{ s.tags[t] }} </small> } }</article>
      @if (isArticle) { <nav class="pager">
        @if (near(1); as p) { <a class="card" [href]="itemUrl(p)" (click)="go($event, p)"><small>{{ tr('← Sebelumnya') }}</small>{{ p.title }}</a> } @else { <span></span> }
        @if (near(-1); as n) { <a class="card next" [href]="itemUrl(n)" (click)="go($event, n)"><small>{{ tr('Berikutnya →') }}</small>{{ n.title }}</a> }</nav> }
      @if (isArticle) { <comment-box [site]="s.path" [slug]="i.slug" /> } }
    @else {
      @if (s.settings.description) { <p class="intro">{{ s.settings.description }}</p> }
      @for (k of kinds; track k[0]) { @if (s[k[0]].length) { <h2>{{ tr(k[1]) }}</h2><div class="grid">
        @for (i of ordered(s[k[0]]); track i.slug) { <a class="card post" [href]="'/' + s.path + '/' + k[0] + '/' + i.slug">
          @if (i.featured_image) { <img [src]="media(i.featured_image)" alt=""> }
          <div>@if (i.featured) { <small>★ </small> }<small>{{ s.categories?.[i.category_id] }}</small><h3>{{ i.title }}</h3><p>{{ excerpt(i.content) }}</p><small>{{ day(i.publish_at) }}</small></div></a> }</div> } }
      @if (!s.articles.length && !s.pages.length) { <p class="card">{{ tr('Belum ada konten yang terbit.') }}</p> }
    }
  </main>
  <footer>@for (m of s.settings.footer; track $index) { <a [href]="link(m.url)">{{ m.label }}</a> }
    <p>{{ s.settings.address }}</p><p>{{ s.settings.email }} {{ s.settings.phone }}</p>
    <p>@for (n of ['instagram', 'facebook', 'youtube']; track n) { @if (s.settings[n]) { <a [href]="s.settings[n]" target="_blank" rel="noopener">{{ n }}</a> } }</p>
    <p><a href="https://situdio.vercel.app/" target="_blank" rel="noopener">situdio.id</a> - {{ s.settings.footer_text || s.name }}</p></footer>
</div>
} @else { <main><p role="status">{{ msg() }}</p></main> }`,
styles: `
.top { background: var(--primary); color: var(--on-primary); display: flex; align-items: center; flex-wrap: wrap; gap: 1rem; padding: .75rem clamp(1rem, 5vw, 4rem); }
.top.center { flex-direction: column; } a { color: inherit; text-decoration: none; }
.brand { display: flex; align-items: center; gap: .75rem; font-weight: 700; font-size: 1.15rem; }
.brand img { width: 40px; height: 40px; object-fit: contain; background: #fff; border-radius: 8px; }
.item { position: relative; display: inline-block; padding: .5rem .75rem; }
.sub { display: none; position: absolute; left: 0; top: 100%; min-width: 11rem; background: var(--primary); border-radius: 8px; padding: .5rem; z-index: 5; }
.sub a { display: block; padding: .35rem; } .item:hover .sub, .item:focus-within .sub { display: block; }
.hero { text-align: center; padding: 3rem 1rem; background: color-mix(in srgb, var(--primary) 10%, white); } .hero { border-bottom: 4px solid var(--secondary); } .post h3, .body a { color: var(--secondary); } .hero h1 { margin: 0; font-size: clamp(1.8rem, 5vw, 2.8rem); }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(15rem, 1fr)); gap: 1rem; }
.post { padding: 0; overflow: hidden; } .post:hover { box-shadow: 0 8px 24px #17203322; } .post img { width: 100%; height: 10rem; object-fit: cover; } .post div { padding: 1rem; } .post h3 { margin: 0; }
.cover { max-width: 100%; border-radius: 8px; margin: 1rem 0; display: block; } .intro { text-align: center; }
article { line-height: 1.7; } .back { justify-self: start; background: var(--primary); color: var(--on-primary); } .pager { display: grid; grid-template-columns: 1fr 1fr; gap: 1rem; } .pager small { display: block; } .next { text-align: right; } footer { text-align: center; padding: 2rem 1rem; border-top: 1px solid #dde2ec; } footer a { margin: 0 .5rem; text-decoration: underline; }
`,
})
export class SitePage implements OnInit {
  private http = inject(HttpClient); private route = inject(ActivatedRoute);
  private title = inject(Title); private meta = inject(Meta);
  kinds = [['articles', 'Artikel'], ['pages', 'Halaman']];
  site = signal<any>(null); item = signal<any>(null); msg = signal('Memuat…');
  textOn = textOn;
  isArticle = this.route.snapshot.params['kind'] === 'articles';
  font() { return ({ serif: 'Georgia, serif', mono: 'ui-monospace, monospace' } as any)[this.site().settings.font] ?? 'system-ui, sans-serif'; }
  menu() {
    const out: any[] = [];
    for (const m of this.site().settings.header ?? []) m.child && out.length ? out.at(-1).children.push(m) : out.push({ ...m, children: [] });
    return out;
  }
  private head(selector: string, tag: string, attrs: Record<string, string>) {
    const el = document.head.querySelector(selector) ?? document.head.appendChild(document.createElement(tag));
    for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
    return el;
  }
  private seo(data: any, item: any) {
    const url = location.origin + location.pathname;
    this.head('link[rel=canonical]', 'link', { rel: 'canonical', href: url });
    this.head('link[rel=icon]', 'link', { rel: 'icon', href: data.settings.favicon || '/logo.png' });
    this.head('#ld', 'script', { id: 'ld', type: 'application/ld+json' }).textContent = JSON.stringify(item
      ? { '@context': 'https://schema.org', '@type': 'Article', headline: item.title, url, datePublished: item.publish_at, author: item.author ? { '@type': 'Person', name: item.author } : undefined }
      : { '@context': 'https://schema.org', '@type': 'WebSite', name: data.name, url });
  }
  excerpt(html: string) { const t = new DOMParser().parseFromString(html, 'text/html').body.textContent?.trim() ?? ''; return t.length > 120 ? t.slice(0, 120) + '…' : t; }
  isDetail = !!this.route.snapshot.params['slug'];
  // Lists are newest first, so +1 is the older article and -1 the newer one.
  near(step: number) { const list = this.site().articles, i = list.findIndex((a: any) => a.slug === this.item()?.slug); return i < 0 ? null : list[i + step] ?? null; }
  itemUrl(i: any) { return `/${this.site().path}/articles/${i.slug}`; }
  // Replace the history entry so "Kembali" still returns to where the reader started.
  go(e: Event, i: any) { e.preventDefault(); location.replace(this.itemUrl(i)); }
  back() { document.referrer.startsWith(location.origin) && history.length > 1 ? history.back() : location.assign('/' + this.site().path); }
  tr(word: string) {
    const en: Record<string, string> = { '← Kembali': '← Back', '← Sebelumnya': '← Previous', 'Berikutnya →': 'Next →', 'Belum ada konten yang terbit.': 'Nothing published yet.', Oleh: 'By', Artikel: 'Articles', Halaman: 'Pages' };
    return this.site().settings.language === 'en' ? en[word] ?? word : word;
  }
  day(value: string) {
    if (!value) return '';
    const { language, timezone } = this.site().settings;
    const format = (zone: string) => new Intl.DateTimeFormat(language || 'id', { dateStyle: 'medium', timeZone: zone }).format(new Date(value));
    try { return format(timezone || 'Asia/Jakarta'); } catch { return format('Asia/Jakarta'); }
  }
  ordered(list: any[]) { return [...list].sort((a, b) => Number(!!b.featured) - Number(!!a.featured)); }
  media(id: string) { return `${API}/public/media/${id}`; }
  link(url: string) { return url.startsWith('https://') ? url : '/' + this.site().path + (url === '/' ? '' : url); }
  async ngOnInit() {
    const { site, kind, slug } = this.route.snapshot.params;
    try {
      const { data } = await firstValueFrom(this.http.get<{ data: any }>(`${API}/public/sites/${encodeURIComponent(site)}`));
      const item = slug ? data[kind]?.find((i: any) => i.slug === slug) : data.pages.find((i: any) => i.slug === data.settings.home) ?? null;
      if (slug && !item) { this.msg.set('Halaman tidak ditemukan.'); return; }
      this.item.set(item); this.site.set(data); this.seo(data, item);
      this.title.setTitle(item ? item.seo_title || item.title : data.name);
      for (const [property, content] of [['og:title', this.title.getTitle()], ['og:type', item ? 'article' : 'website'], ['og:url', location.href]])
        this.meta.updateTag({ property, content }, `property='${property}'`);
      if (item?.featured_image) this.meta.updateTag({ property: 'og:image', content: this.media(item.featured_image) }, "property='og:image'");
      this.meta.updateTag({ name: 'keywords', content: data.settings.keywords || '' });
      this.meta.updateTag({ name: 'description', content: (item ? item.seo_description : data.settings.description) || '' });
    } catch { this.msg.set('Website tidak ditemukan.'); }
  }
}
