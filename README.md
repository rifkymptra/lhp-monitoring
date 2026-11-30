# SIPANDU — Sistem Informasi Perjalanan Dinas Terpadu

Aplikasi web **Mobile-First & PWA-ready** untuk membuat Laporan Hasil Perjalanan Dinas (LHP) secara otomatis ke format **DOCX & PDF**, dilengkapi **Kalender Anti-Bentrok (1 hari maks 1 LHP)**, **Blokir Tanggal Admin**, dan **Monitoring Geolokasi Lapangan**.

## Fitur Utama
1. **LHP Auto-Generator (DOCX & PDF)** — Mengikuti format resmi `LHP TF SE2026.docx`, mendukung multi-foto, mode `DRAFT` → `FINAL`, serta tanda tangan digital otomatis (coret di layar atau upload gambar).
2. **Geolokasi Foto (EXIF + Live Camera GPS)** — Otomatis membaca koordinat & waktu asli EXIF dari foto galeri *sebelum* kompresi otomatis (~150–250 KB/foto), serta tombol **Ambil Foto Langsung** dengan GPS HP real-time.
3. **Kalender Anti-Bentrok & Blokir Admin** — Aturan keras `1 pegawai = maks 1 LHP/hari` di level database + blokir tanggal oleh Admin dengan scope **Global**, **Per Tim**, atau **Per Pegawai** (mode Blokir Penuh atau Khusus Kegiatan).
4. **Dashboard Monitoring & Peta Interaktif** — Ketua Tim otomatis hanya melihat tim yang diketuainya; Pimpinan (Kepala) & Admin dapat melihat semua tim lengkap dengan peta OpenStreetMap (Leaflet) dan filter status GPS (`Terverifikasi`, `Tanggal Foto Beda`, `Tanpa GPS`).
5. **Panel Admin + Import Massal CSV/Excel** — Kelola akun pegawai, import massal via CSV/Excel (dilengkapi template CSV), atur tim & ketua tim, serta blokir kalender.

---

## Panduan Setup (Supabase Gratis + Vercel)

### 1. Siapkan Project Supabase
1. Buat project baru di [supabase.com](https://supabase.com).
2. Ambil **Connection String** PostgreSQL di `Settings -> Database -> Connection string` (pilih tab **Transaction Pooler** port `6543`, atau **Session Pooler** port `5432`).
3. Buat Storage Bucket di menu **Storage**:
   - Nama bucket: `sipandu-media`
   - Centang **Public bucket** agar foto & tanda tangan dapat ditampilkan di web dan dokumen.
4. Ambil `Project URL` dan `service_role` key di `Settings -> API`.

### 2. Konfigurasi `.env.local`
Copy `.env.example` menjadi `.env.local` lalu isi semua nilainya:
```bash
cp .env.example .env.local
```

### 3. Push Schema Database & Seed Akun Admin Awal
```bash
npm run db:push
npm run db:seed
```
Akun Admin awal default (dapat diubah di `.env.local`):
- **Username**: `admin`
- **Password**: `AdminSipandu2026!`

### 4. Jalankan Lokal
```bash
npm run dev
```
Buka `http://localhost:3000`.

---

## Panduan Migrasi ke VPS (Tahun 2027 — Zero Rewrite!)
Aplikasi ini dirancang bebas *vendor lock-in*:
1. Dump database PostgreSQL Supabase (`pg_dump`) dan restore ke PostgreSQL di VPS.
2. Ubah `.env` di VPS:
   - `DATABASE_URL` → PostgreSQL lokal VPS
   - `STORAGE_PROVIDER="local"` (foto otomatis tersimpan di folder lokal VPS / volume Docker)
3. Jalankan dengan Docker (`Dockerfile` sudah disediakan, `next.config.ts` sudah memakai `output: "standalone"`).
