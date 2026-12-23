// Run against a live API with two client accounts (A and B), each with one website.
const { API = 'http://localhost:8080/api/v1', API_KEY, A_EMAIL, A_PASSWORD, B_EMAIL, B_PASSWORD } = process.env;
async function login(email, password) {
  const r = await fetch(`https://identitytoolkit.googleapis.com/v1/accounts:signInWithPassword?key=${API_KEY}`,
    { method: 'POST', body: JSON.stringify({ email, password, returnSecureToken: true }) });
  const d = await r.json();
  if (!d.idToken) throw new Error(`login gagal untuk ${email}: ${d.error?.message}`);
  return d.idToken;
}
const call = (path, token, method = 'GET', body) => fetch(API + path,
  { method, body, headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) } });
const a = await login(A_EMAIL, A_PASSWORD), b = await login(B_EMAIL, B_PASSWORD);
const site = (await (await call('/websites', b)).json()).data?.[0]?.id;
if (!site) throw new Error('Client B belum punya website');
let failed = 0;
async function expect(name, want, ...args) {
  const got = (await call(...args)).status;
  if (got !== want) failed++;
  console.log(`${got === want ? 'LULUS' : 'GAGAL'} ${name} (${got}, harus ${want})`);
}
await expect('tanpa token', 401, '/auth/me');
await expect('token palsu', 401, '/auth/me', 'x.y.z');
await expect('client ke endpoint admin', 403, '/admin/clients', a);
await expect('B membaca website sendiri', 200, `/websites/${site}`, b);
await expect('A membaca website B', 404, `/websites/${site}`, a);
// Empty bodies: nothing changes even if a check were missing.
await expect('A mengubah website B', 404, `/websites/${site}`, a, 'PUT', '{}');
for (const p of ['content/articles', 'media', 'comments', 'settings', 'users', 'overview'])
  await expect(`A membaca ${p} milik B`, 404, `/websites/${site}/${p}`, a);
await expect('A menulis artikel di website B', 404, `/websites/${site}/content/articles`, a, 'POST', '{}');
console.log(failed ? `${failed} pemeriksaan GAGAL` : 'Semua pemeriksaan lulus');
process.exit(failed ? 1 : 0);
