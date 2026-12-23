import { inject, Injectable, signal } from '@angular/core';
import { HttpClient, HttpInterceptorFn } from '@angular/common/http';
import { CanActivateFn, Router } from '@angular/router';
import { initializeApp } from 'firebase/app';
import { getAuth, signInWithEmailAndPassword, sendPasswordResetEmail, signOut } from 'firebase/auth';
import { from, firstValueFrom, switchMap } from 'rxjs';

// Public web config (not a secret). Copy apiKey from Firebase console > Project settings.
const fb = getAuth(initializeApp({ apiKey: 'AIzaSyDE3fS2ex_Yk6qI8ne3jFn92FF1ijZ9IOo', authDomain: 'cms-nexus-65d33.firebaseapp.com', projectId: 'cms-nexus-65d33' }));
export const API = location.hostname === 'localhost' ? 'http://localhost:8080/api/v1' : 'https://situdio-nexus-api.vercel.app/api/v1';
export interface Me { uid: string; role: 'admin' | 'client'; client_id: string }

@Injectable({ providedIn: 'root' })
export class Auth {
  private http = inject(HttpClient);
  me = signal<Me | null>(null);
  async load() {
    await fb.authStateReady();
    if (!fb.currentUser) return null;
    const r = await firstValueFrom(this.http.get<{ data: Me }>(`${API}/auth/me`));
    this.me.set(r.data);
    return r.data;
  }
  async login(email: string, password: string) { await signInWithEmailAndPassword(fb, email, password); return this.load(); }
  reset(email: string) { return sendPasswordResetEmail(fb, email); }
  async logout() { await signOut(fb); this.me.set(null); }
}

export const tokenInterceptor: HttpInterceptorFn = (req, next) =>
  !fb.currentUser || !req.url.startsWith(API) ? next(req) :
  from(fb.currentUser.getIdToken()).pipe(switchMap(t => next(req.clone({ setHeaders: { Authorization: `Bearer ${t}` } }))));

export const roleGuard = (role: Me['role']): CanActivateFn => async () => {
  const auth = inject(Auth), router = inject(Router);
  const me = await auth.load().catch(() => null);
  return me?.role === role || router.parseUrl('/login');
};
