# API (awalan /api/v1)
Respons: {"success":true,"data":...} atau {"success":false,"error":"..."}. Selain /public dan /auth/register-admin, kirim Authorization: Bearer <ID token>.

## Publik
GET /public/sites/:path · GET /public/sites/:path/sitemap.xml · GET|POST /public/sites/:path/comments/:slug · GET /public/media/:id

## Admin
GET /admin/dashboard, /admin/stats, /admin/activity · GET|POST /admin/clients · PUT /admin/clients/:id, /:id/status, /:id/modules · GET|PUT|DELETE /admin/clients/:id/login · POST /admin/websites · DELETE /admin/websites/:id · GET|POST /admin/themes · PUT|DELETE /admin/themes/:tid

## Website (pemilik atau Admin)
GET /auth/me · GET /websites · GET|PUT /websites/:id · di bawah /websites/:id: GET /dashboard, /themes · GET|PUT /settings · GET|POST /content/:kind (q, status, sort, page) · PUT|DELETE /content/:kind/:item · GET|POST /media · PUT|DELETE /media/:item · GET /comments · PUT|DELETE /comments/:item
