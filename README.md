# Situdio Nexus, Phase 1 (fondasi)

## Arsitektur
Angular -> (Firebase ID Token) -> API Go/Gin -> Firestore. Browser hanya memakai Firebase Auth; semua data lewat API, sehingga rules Firestore/Storage menolak akses langsung.
Login dilakukan Firebase SDK di browser, lalu diverifikasi lewat GET /auth/me (tidak ada POST /auth/login).

## Menjalankan
1. Aktifkan Email/Password di Firebase Authentication, buat user admin.
2. Di Firestore buat `users/{UID}`: `role="admin"`, `status="active"`.
3. Backend (export variabel dari `.env.example`): `cd backend && go mod tidy && go run ./cmd/api`
4. Isi apiKey di `frontend/angular-app/src/auth.ts`, lalu `npm install && npm start`.

User client: `users/{UID}` dengan `role="client"`, `client_id`, `status="active"`.

## Data
users(role, client_id, status) · clients(organization, email, status, created_*) · websites(client_id, ...) · activity_logs(action, client_id, created_*)

## API
GET /api/v1/auth/me, GET /api/v1/websites/:id, GET|POST /api/v1/admin/clients, PUT /admin/clients/:id[/status], GET /admin/dashboard, POST /admin/websites, GET /websites, PUT /websites/:id

## Pengujian
`cd backend && go test ./internal/tenant`

## Phase 2
Statistik, client (tambah, edit, status, arsip, cari, filter, halaman), website (tambah, daftar, ubah nama). Index: `firebase deploy --only firestore,storage --project cms-nexus-65d33`.

## Belum ada
Grafik, detail client, hapus website, modul CMS, rate limiting, test integrasi, panduan deployment.
