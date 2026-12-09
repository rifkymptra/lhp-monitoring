<p align="center">
  <img src="public/sipandu-logo-horizontal.png" alt="SIPANDU — BPS Kabupaten Garut" width="340" />
</p>

# SIPANDU — Sistem Informasi Perjalanan Dinas Terpadu

**Aplikasi Resmi Pengelolaan Laporan Hasil Perjalanan Dinas (LHP) — BPS Kabupaten Garut**

> **Live Aplikasi:** https://lhp-bpsgarut.vercel.app/

Aplikasi web **Mobile-First & PWA-ready** untuk menyusun Laporan Hasil Perjalanan Dinas (LHP) secara otomatis ke format **Word (`.docx`) & PDF**, lengkap dengan **Form Pengawasan Resmi SPKRT 2027**, **Perpustakaan Template Form & Form Builder Layar Penuh**, **Bank Foto Lapangan (Silent GPS)**, **Kalender Pribadi & Kalender Tim**, serta **Monitoring Peta Lapangan**.

---

## Fitur Utama

### 1. LHP Auto-Generator (Word `.docx` & PDF)
- Mendukung 3 format formulir kegiatan: **LHP Standar**, **Form Resmi SPKRT 2027**, dan **Template Kustom dari Form Builder**.
- **2 Mode Ekspor Terpisah:**
  - **LHP Saja:** 1 halaman A4 pas dengan ukuran foto tetap agar bingkai tabel tidak terpotong ke halaman berikutnya.
  - **Paket Lengkap (Form + LHP):** 3 halaman A4 rapi beserta kop & logo resmi BPS serta SPKRT 2027.
- Mendukung alur `DRAFT` → `FINAL`, multi-foto dokumentasi, pengaturan pejabat **Kepala BPS Kabupaten Garut**, serta **Tanda Tangan Digital** (coret langsung di layar/mouse atau unggah gambar).

### 2. Form Resmi SPKRT 2027 & Referensi Wilayah Garut
- Dropdown berjenjang wilayah Kabupaten Garut (**42 Kecamatan, 422 Desa, 8.790 SLS**).
- *Skip logic* otomatis (`P.16 = 3` melewati `P.17` & `P.18`), narasi LHP otomatis berformat poin strip (`-`), serta penandaan isian opsional (`Boleh dikosongkan`).

### 3. Perpustakaan Template Form & Form Builder Layar Penuh (`/admin/forms`)
- Admin dapat membuat, mengedit, menduplikasi, dan menghapus template form kustom secara terpisah lalu memilihnya langsung lewat dropdown pada tim/kegiatan mana pun.
- **Editor 2 Kolom + Live Preview Sticky:** Menyusun berbagai tipe pertanyaan (Wilayah Garut, Teks, Paragraf, Radio, Checkbox, Angka), aturan *skip logic*, narasi auto-LHP dengan chip variabel `{{kode}}`, serta preview **Hasil LHP** & **Simulasi Form** interaktif.
- Dilengkapi indikator **"Belum disimpan"** serta **modal konfirmasi & peringatan browser** saat berpindah halaman atau menutup tab sebelum menyimpan.

### 4. Bank Foto Lapangan & Geolokasi Latar Belakang (*Silent GPS*)
- Pegawai dapat memotret cepat dari lapangan via **Kamera Langsung** di dalam aplikasi dan menyimpannya ke **Bank Foto Lapangan** untuk dilampirkan ke LHP kapan saja.
- Koordinat GPS & metadata EXIF direkam diam-diam di latar belakang (dengan filter anti koordinat kosong/Null Island `(0,0)`), **tidak ditampilkan di antarmuka pegawai**, dan hanya muncul untuk **Admin, Pimpinan, serta Ketua Tim** pada peninjauan & monitoring.

### 5. Kalender Anti-Bentrok & Kalender Tim (`/calendar`)
- **Aturan Keras 1 Hari = Maks 1 LHP** per pegawai di level database (`UNIQUE(user_id, task_date)`).
- **Penanda Tanggal Admin (*Soft Warning*):** Scope Global, Per Tim, atau Per Pegawai (multi-pilih) dengan proteksi anti *double-submit*.
- **Kalender Tim:** Khusus Admin, Pimpinan, dan Ketua Tim untuk melihat siapa saja yang membuat LHP pada setiap tanggal (dapat difilter per kegiatan atau seluruh kegiatan terkait).

### 6. Monitoring Peta Interaktif (`/monitoring`)
- Peta **Leaflet + OpenStreetMap** yang memetakan sebaran lokasi dokumentasi lapangan beserta filter status verifikasi GPS (`Terverifikasi`, `Tanggal Foto Berbeda`, `Tanpa GPS`).
- Ketua Tim otomatis hanya melihat tim yang diketuainya; Admin & Pimpinan dapat memantau seluruh tim.

### 7. Panel Admin & Import Pegawai Khusus Excel (`.xlsx`)
- **Import Massal Khusus Excel (`.xlsx`)** menggunakan `exceljs`:
  - Tombol **Download Template Excel** menghasilkan file `.xlsx` dengan 2 sheet (*Data Pegawai* berformat teks `@` pada kolom NIP agar 18 digit tidak menjadi notasi ilmiah + *Petunjuk Pengisian* berisi daftar kode tim aktif otomatis dari database).
  - Validasi *magic bytes* ZIP/XLSX, batas ukuran 5MB, dan batas 500 baris per impor.
- Manajemen akun pegawai (username & password minimal **5 karakter**), manajemen tim & anggota cepat untuk 40+ pegawai (pencarian, *Pilih Semua*, toggle Ketua Tim), serta pengaturan Kepala BPS.

### 8. Pengalaman Pengguna (UX) & Identitas Visual
- **Rebranding Logo SIPANDU:** Menggunakan simbol **Pin-S** (App Icon 1:1 untuk ikon HP, favicon, sidebar, dan mobile header) serta **Logo Horizontal** pada halaman login, dengan tetap mempertahankan logo resmi BPS & SPKRT di dalam dokumen ekspor LHP.
- **Beranda Minimalis:** Sapaan otomatis sesuai waktu, ringkasan KPI, filter/pencarian, dan **pagination server-side** (10 item per halaman).
- **Toast Notification Global:** Notifikasi pop-up minimalis untuk setiap aksi simpan, finalisasi, import/export, maupun galat (tetap tampil mulus lintas perpindahan halaman).
- **Dialog Konfirmasi Standar** pada seluruh aksi hapus/penting serta navigasi responsif (Sidebar desktop & Bottom Bar mobile).

### 9. Instalasi Sebagai Aplikasi di HP (Android & iPhone — PWA / WebAPK)
SIPANDU mendukung **Progressive Web App (PWA) penuh**, sehingga dapat dipasang langsung di layar utama & *App Drawer* HP tanpa perlu membagikan file `.apk` manual atau melewati Google Play Store:
- **Android (Chrome):** Buka `https://lhp-bpsgarut.vercel.app/`, login, lalu ketuk tombol **Pasang** di bilah atas (atau menu `⋮ → Install aplikasi`). Aplikasi otomatis terpasang sebagai **WebAPK** layar penuh tanpa *address bar*, dilengkapi *splash screen*, ikon *maskable* Pin-S, serta *long-press shortcuts* (**Jepret Foto** & **Buat LHP**).
- **iPhone / iPad (Safari):** Ketuk tombol **Pasang** untuk panduan singkat, atau ketuk ikon **Bagikan (Share) → Tambahkan ke Layar Utama**.
- **Auto-Update & Aman:** Seluruh data & pembaruan fitur otomatis sinkron tanpa perlu install ulang. Service Worker (`public/sw.js`) tidak pernah meng-cache `/api/*` maupun data sensitif pengguna, serta menyediakan halaman `offline.html` yang ramah saat sinyal putus di lapangan.
- **Buku Panduan Pengguna:** Tersedia panduan lengkap bergambar dan ramah pemula pada berkas [`Panduan_Pengguna_SIPANDU_BPS_Garut.pdf`](./Panduan_Pengguna_SIPANDU_BPS_Garut.pdf).

---

## Keamanan Sistem (*Security Hardening*)

- **Autentikasi & Pencabutan Sesi:** Password di-hash dengan `bcryptjs`, sesi memakai JWT `HS256` dalam cookie `httpOnly` + `sameSite: "lax"` + `secure` (produksi). Server mewajibkan `AUTH_SECRET` minimal 32 karakter saat produksi, dan kolom `token_version` otomatis mencabut sesi lama ketika password diubah/direset, role diubah, atau akun dinonaktifkan.
- **Media Privat Terautentikasi:** Seluruh foto dokumentasi & tanda tangan diakses melalui proxy `/api/media/[folder]/[filename]` yang memverifikasi sesi dan hak akses per berkas (kompatibel dengan bucket **Private** di Supabase Storage maupun folder privat `storage/uploads/` di VPS).
- **Validasi Upload *Magic Bytes*:** Memeriksa header biner asli file (`JPEG`, `PNG`, `WebP`) sehingga menolak file SVG (potensi XSS) maupun file palsu dengan MIME yang dimanipulasi.
- **Perlindungan Aplikasi:** Bebas SQL Injection (Drizzle ORM), popup peta Leaflet dibangun dengan DOM `textContent` (bebas Stored XSS), HTTP Security Headers (`X-Frame-Options`, `X-Content-Type-Options`, `Referrer-Policy`, `Permissions-Policy`, `HSTS`), validasi UUID di seluruh rute dinamis, proteksi *path traversal* & anti-SSRF, serta pembatasan keanggotaan tim di sisi server.
- **Audit Log:** Tabel `audit_logs` otomatis mencatat aksi penting Admin & sistem (`GET /api/admin/audit-logs`).

---

## Tech Stack

- **Framework:** Next.js 15 (App Router, TypeScript) & Tailwind CSS v4
- **Database & ORM:** PostgreSQL (Supabase) + Drizzle ORM
- **Dokumen & Excel:** `docx`, `@react-pdf/renderer`, `exceljs`
- **Peta & Media:** Leaflet + OpenStreetMap, `exifr`, Supabase Storage / Local Private Storage
- **Keamanan & Validasi:** `jose` (JWT), `bcryptjs`, `zod`

---

## Panduan Setup Lokal & Deploy Vercel

### 1. Siapkan Project Supabase
1. Buat project di [supabase.com](https://supabase.com).
2. Ambil **Connection String** PostgreSQL di `Settings → Database → Connection string` (tab **Transaction Pooler**, port `6543`).
3. Buat Storage Bucket di menu **Storage**:
   - Nama bucket: `sipandu-media`
   - Disarankan diatur sebagai **Private bucket** (karena akses media sudah melalui proxy terautentikasi `/api/media/...`).
4. Ambil `Project URL` dan `service_role` key di `Settings → API`.

### 2. Konfigurasi Environment Variables
Salin `.env.example` menjadi `.env.local` (untuk lokal) atau masukkan ke **Vercel → Project Settings → Environment Variables**:

| Variabel | Keterangan |
|---|---|
| `DATABASE_URL` | Connection string PostgreSQL (Transaction Pooler port `6543` di Supabase) |
| `AUTH_SECRET` | String acak **minimal 32 karakter** (wajib di produksi) |
| `STORAGE_PROVIDER` | `supabase` (wajib untuk Vercel) atau `local` (untuk dev lokal / VPS) |
| `NEXT_PUBLIC_SUPABASE_URL` | URL project Supabase (`https://xxxx.supabase.co`) |
| `SUPABASE_SERVICE_ROLE_KEY` | Key `service_role` dari Supabase |
| `SUPABASE_STORAGE_BUCKET` | Nama bucket Storage (`sipandu-media`) |

### 3. Inisialisasi Database & Seed Admin Awal
```bash
npx tsx src/db/migrate-form-builder.ts
npx tsx src/db/migrate-form-templates.ts
npx tsx src/db/migrate-security-hardening.ts
npm run db:seed
```

### 4. Jalankan Lokal
```bash
npm install
npm run dev
```
Buka `http://localhost:3000`.

---

## Panduan Migrasi ke VPS (Tahun 2027 — Zero Rewrite)

Aplikasi ini dirancang bebas *vendor lock-in*:
1. Dump database PostgreSQL dari Supabase (`pg_dump`) dan restore ke PostgreSQL di VPS.
2. Unduh isi bucket `sipandu-media` ke folder `storage/uploads/` (di-mount sebagai volume Docker).
3. Ubah environment di VPS:
   - `DATABASE_URL` → PostgreSQL lokal VPS
   - `STORAGE_PROVIDER="local"`
4. Bangun & jalankan memakai `Dockerfile` yang sudah tersedia (`next.config.ts` otomatis mengaktifkan `output: "standalone"` saat tidak berjalan di Vercel).

---

## Pengembang

Dibuat oleh **Rifky Maulana Putra** (2026) untuk mendukung pengelolaan Perjalanan Dinas di **BPS Kabupaten Garut**.
