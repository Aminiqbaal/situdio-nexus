# Instalasi
Kebutuhan: Node.js 22.22.3+ atau 24, Go 1.24+, Firebase CLI, proyek Firebase (Auth Email/Password dan Firestore aktif).

1. Buat private key service account, simpan di luar folder proyek.
2. Salin backend/.env.example menjadi backend/.env, isi nilainya (ADMIN_EMAIL opsional).
3. Isi apiKey web di frontend/angular-app/src/auth.ts.
4. firebase deploy --only firestore --project <PROJECT_ID>
5. BE: cd backend; set -a; source .env; set +a; go mod tidy; go run ./cmd/api
6. FE: cd frontend/angular-app; npm install; npm start
7. Buka http://localhost:4200/register dengan email admin, verifikasi, lalu aktifkan.
