# Arsitektur
Angular (browser) -> REST /api/v1 (Go, Gin) -> Firestore, Firebase Auth, Storage (atau ./uploads saat pengembangan).

## Autentikasi dan otorisasi
Login lewat Firebase SDK. API memverifikasi ID token (termasuk pencabutan), lalu membaca role dan client_id dari users/{uid}. Nilai dari browser tidak dipercaya.
- admin: seluruh data. client: hanya website dengan client_id miliknya; client nonaktif atau arsip ditolak.
- Modul yang dimatikan Admin ditolak di backend (403).
- Rules Firestore dan Storage menolak semua akses langsung.
