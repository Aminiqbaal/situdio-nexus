# Pengujian
Otomatis: cd backend && go test ./internal/... (akses tenant, slug, alamat website, domain, rate limit).

Belum ada: test API untuk autentikasi dan isolasi tenant.

Uji manual isolasi: buat dua client, login sebagai client A, panggil /websites/<id milik B>/content/articles. Harus 404.
