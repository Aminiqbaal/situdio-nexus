import { Component, EventEmitter, Input, Output } from '@angular/core';

// Dark text on light theme colors keeps buttons readable.
export function textOn(hex: string) {
  if (!/^#[0-9a-f]{6}$/i.test(hex)) return '#fff';
  const [r, g, b] = [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
  return r * 0.299 + g * 0.587 + b * 0.114 > 150 ? '#111' : '#fff';
}

@Component({ selector: 'app-shell', template: `
<div class="shell" [class.open]="open" [style.--primary]="color || null" [style.--on-primary]="textOn(color)">
<aside [style.background]="color || '#172a52'" [style.color]="textOn(color)">
  <img [src]="logo || '/logo.png'" alt="Logo" width="48" height="48"><strong>{{ title }}</strong>
  @for (i of items; track i[0]) { <button [class.on]="active === i[0]" (click)="open = false; activeChange.emit(i[0])">{{ i[1] }}</button> }
  <button (click)="logout.emit()">Keluar</button></aside>
<div class="main"><header class="bar-top"><button class="menu" (click)="open = !open" aria-label="Menu">☰</button><span>{{ title }} › <b>{{ label() }}</b></span></header>
<section><ng-content /></section>
<footer><a href="https://situdio.vercel.app/" target="_blank" rel="noopener">situdio.id</a> - {{ footer || title }}</footer></div></div>` })
export class Shell {
  textOn = textOn; open = false;
  label() { return this.items.find(i => i[0] === this.active)?.[1] ?? ''; }
  @Input() title = ''; @Input() items: string[][] = []; @Input() active = ''; @Input() logo = ''; @Input() color = ''; @Input() footer = '';
  @Output() activeChange = new EventEmitter<string>(); @Output() logout = new EventEmitter<void>();
}
