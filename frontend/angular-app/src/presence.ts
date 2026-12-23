import { Component, inject, OnDestroy, OnInit, signal } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { API } from './auth';

// Client dashboard: tells the API this user is still here.
@Component({ selector: 'client-presence', template: '' })
export class ClientPresence implements OnInit, OnDestroy {
  private http = inject(HttpClient); private timer?: ReturnType<typeof setInterval>;
  private beat = () => this.http.post(`${API}/presence`, {}).subscribe({ error: () => {} });
  ngOnInit() { this.beat(); this.timer = setInterval(this.beat, 30_000); }
  ngOnDestroy() { clearInterval(this.timer); }
}

@Component({ selector: 'online-badge', template: `
<div class="online">
  @if (open()) { <div class="online-list">@for (u of users(); track $index) { <p><b>{{ u.client }}</b><br><small>{{ u.email }}</small></p> } @empty { <p>Belum ada client online.</p> }</div> }
  <button type="button" (click)="open.set(!open())" [attr.aria-expanded]="open()">👤 {{ failed() ? '–' : users().length }} User Online</button>
</div>` })
export class OnlineBadge implements OnInit, OnDestroy {
  private http = inject(HttpClient); private timer?: ReturnType<typeof setInterval>;
  users = signal<any[]>([]); open = signal(false); failed = signal(false);
  private load = () => this.http.get<{ data: any[] }>(`${API}/admin/online`).subscribe({
    next: r => { this.users.set(r.data); this.failed.set(false); },
    error: () => { this.users.set([]); this.failed.set(true); },
  });
  ngOnInit() { this.load(); this.timer = setInterval(this.load, 10_000); }
  ngOnDestroy() { clearInterval(this.timer); }
}
