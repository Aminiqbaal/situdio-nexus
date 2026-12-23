import { HttpInterceptorFn } from '@angular/common/http';
import { finalize, tap } from 'rxjs';

let pending = 0;
const busy = (n: number) => document.body.classList.toggle('busy', (pending += n) > 0);
function offline() {
  if (document.querySelector('.offline')) return;
  const box = document.createElement('div');
  box.className = 'offline'; box.setAttribute('role', 'alert');
  box.textContent = 'Tidak bisa terhubung ke server. Periksa koneksi atau pastikan API berjalan.';
  document.body.append(box); setTimeout(() => box.remove(), 6000);
}
export const loadingInterceptor: HttpInterceptorFn = (req, next) => {
  if (/\/(presence|admin\/online)$/.test(req.url)) return next(req);
  busy(1);
  return next(req).pipe(tap({ error: e => { if (e.status === 0) offline(); } }), finalize(() => busy(-1)));
};
