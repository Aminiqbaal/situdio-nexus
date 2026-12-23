# Deployment (rencana, belum diuji)
1. Aktifkan Firebase Storage, set FIREBASE_STORAGE_BUCKET. File di ./uploads harus dipindahkan sendiri.
2. API: hosting yang mendukung proses Go (misalnya Cloud Run). Set GIN_MODE=release, FIREBASE_PROJECT_ID, ALLOWED_ORIGIN, PUBLIC_URL, ADMIN_EMAIL. Jadwal terbit butuh minimal satu instance selalu hidup.
3. Frontend: ganti API di src/auth.ts, build dengan npm run build, deploy dist/app/browser ke Vercel dengan rewrite SPA ke index.html.
4. firebase deploy --only firestore,storage

Catatan: rate limit disimpan per instance. Di belakang proxy, atur trusted proxies agar IP pengunjung terbaca.
