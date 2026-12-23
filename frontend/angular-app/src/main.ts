import { loadingInterceptor } from './loading';
import { Component, inject, signal } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { provideHttpClient, withInterceptors } from '@angular/common/http';
import { provideRouter, Router, RouterOutlet } from '@angular/router';
import { FormBuilder, ReactiveFormsModule, Validators } from '@angular/forms';
import { SitePage } from './site';
import { RegisterPage } from './register';
import { AdminPage, ClientPage } from './pages';
import { Auth, roleGuard, tokenInterceptor } from './auth';

@Component({ selector: 'login-page', imports: [ReactiveFormsModule], template: `
<main><img src="/logo.png" alt="Logo Situdio Nexus" width="88"><h1>Situdio Nexus</h1><p>Manage Everything. From One Platform.</p><form [formGroup]="f" (ngSubmit)="login()">
  <input formControlName="email" type="email" placeholder="Email" aria-label="Email">
  <div class="pw"><input formControlName="password" [type]="show() ? 'text' : 'password'" placeholder="Password" aria-label="Password" autocomplete="current-password">
  <button type="button" (click)="show.set(!show())" [attr.aria-pressed]="show()">{{ show() ? 'Sembunyikan' : 'Lihat' }}</button></div>
  <button [disabled]="f.invalid || busy()">{{ busy() ? 'Memproses…' : 'Masuk' }}</button>
  <button type="button" [disabled]="f.controls.email.invalid" (click)="reset()">Kirim email reset password</button>
</form><p role="status">{{ msg() }}</p></main>` })
class LoginPage {
  private auth = inject(Auth); private router = inject(Router);
  f = inject(FormBuilder).nonNullable.group({ email: ['', [Validators.required, Validators.email]], password: ['', Validators.required] });
  busy = signal(false); msg = signal(''); show = signal(false);
  async login() {
    this.busy.set(true); this.msg.set('');
    const { email, password } = this.f.getRawValue();
    try { const me = await this.auth.login(email, password); await this.router.navigateByUrl('/' + me!.role); }
    catch { this.msg.set('Gagal masuk. Periksa email, password, dan status akun.'); }
    this.busy.set(false);
  }
  async reset() {
    try { await this.auth.reset(this.f.controls.email.value); this.msg.set('Jika email terdaftar, tautan reset sudah dikirim.'); }
    catch { this.msg.set('Email reset gagal dikirim. Coba lagi.'); }
  }
}

@Component({ selector: 'app-root', imports: [RouterOutlet], template: '<router-outlet />' })
class App {}

bootstrapApplication(App, { providers: [
  provideHttpClient(withInterceptors([loadingInterceptor, tokenInterceptor])),
  provideRouter([
    { path: 'login', component: LoginPage },
    { path: 'register', component: RegisterPage },
    { path: 'admin', component: AdminPage, canActivate: [roleGuard('admin')] },
    { path: 'client', component: ClientPage, canActivate: [roleGuard('client')] },
    { path: ':site', component: SitePage },
    { path: ':site/:kind/:slug', component: SitePage },
    { path: '**', redirectTo: 'login' },
  ]),
] });
