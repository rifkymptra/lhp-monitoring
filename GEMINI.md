---
description: Panduan arsitektur, aturan bisnis, standar keamanan, dan preferensi kerja proyek SIPANDU BPS Kabupaten Garut.
---

# SIPANDU — BPS Kabupaten Garut (`lhp-monitoring`)

Aplikasi web & PWA **Sistem Informasi Perjalanan Dinas Terpadu (SIPANDU)** untuk pencatatan, pemantauan, dan ekspor Laporan Hasil Perjalanan Dinas (LHP) pegawai **BPS Kabupaten Garut**.

- **Produksi**: `https://lhp-bpsgarut.vercel.app/`
- **Pengembang / Kredit**: Rifky Maulana Putra (2026)
- **Hosting & Region**: Vercel (`icn1` Seoul via `vercel.json`) + Supabase Postgres & Storage (`ap-northeast-2` Seoul) — **pertahankan co-location Seoul** agar latensi rendah.

---

## 1. Tech Stack & Struktur Utama

- **Framework**: Next.js 15 (`App Router` untuk UI & mayoritas API, **`Pages Router` khusus endpoint PDF**), React 19, TypeScript, Tailwind CSS v4.
- **Database & Storage**: PostgreSQL (Supabase + Supavisor) via Drizzle ORM (`src/db/schema.ts`, `src/db/index.ts`) dan Supabase Storage (`src/lib/storage.ts`, privat via proxy `/api/media/[...path]`).
- **Dokumen & Media**: `@react-pdf/renderer` (PDF), `docx` (Word `.docx`), `exceljs` (Impor/Ekspor Excel `.xlsx`), `exifr` (EXIF GPS), `leaflet` (Peta sebaran GPS).
- **Auth**: Cookie JWT (`jose`) + sesi di DB (`src/lib/session.ts`, `src/lib/auth.ts`, `src/lib/auth-user.ts`) + password `bcryptjs`.

### Peta File Kunci
- **UI Utama**: `src/components/AppShell.tsx` (navigasi 5 tab mobile + context `useCurrentUser()`), `LhpEditor.tsx`, `LiveCameraModal.tsx`, `SpkrtFormSection.tsx`, `CustomFormSection.tsx`, `FormBuilderWorkspace.tsx`, `MonitoringMap.tsx`, `PwaProvider.tsx`, `ToastProvider.tsx`.
- **Halaman App**: `src/app/(app)/` → `dashboard`, `photos` (Bank Foto), `lhp/new`, `lhp/[id]`, `rekap`, `calendar`, `monitoring`, `profile`, `admin`, `admin/forms/*`.
- **API PDF (Pages Router)**: `src/pages/api/lhps/[id]/pdf.ts`, `src/pages/api/lhps/batch-pdf.ts`.
- **API Word & Lainnya (App Router)**: `src/app/api/lhps/[id]/docx/route.ts`, `src/app/api/lhps/batch-docx/route.ts`, `src/app/api/admin/bootstrap/route.ts`, `src/app/api/field-photos/route.ts`, `src/app/api/media/[...path]/route.ts`.
- **Engine Dokumen & GPS**: `src/lib/lhp-pdf.tsx`, `src/lib/lhp-docx.ts`, `src/lib/batch-lhp.ts`, `src/lib/photo-stamp.ts`, `src/lib/reverse-geocode.ts`, `src/lib/offline-photo-queue.ts`.
- **Data Wilayah Garut**: `src/data/garut-wilayah.json` (42 Kecamatan, 442 Desa/Kelurahan, SLS resmi — perbarui dari `list_sls.xlsx` via `npm run wilayah:sync`).
- **PWA**: `public/manifest.json`, `public/sw.js` (`sipandu-shell-v3`), ikon `public/sipandu-icon.png` & `public/sipandu-logo-horizontal.png`.

---

## 2. Aturan Bisnis & Domain BPS Garut

1. **4 Peran (`role`)**:
   - `PEGAWAI`: kelola Bank Foto, buat/edit/unduh LHP sendiri, Rekap & ekspor gabungan milik sendiri, Kalender pribadi.
   - `KETUA_TIM`: semua hak Pegawai + Kalender Tim, Rekap & ekspor gabungan anggota tim, Peta GPS tim.
   - `PIMPINAN`: akses pantau seluruh tim (Rekap, Kalender, Peta GPS, unduh LHP).
   - `ADMIN`: kelola User (satuan & impor `.xlsx`), Tim/Kegiatan, Pengingat Kalender, Form Builder, Pengaturan, Audit Log.
2. **Aturan Kalender, Penanda Rencana & Alokasi Rentang**:
   - **1 Hari = Maksimal 1 LHP** per pegawai (`src/lib/calendar-rules.ts`).
   - Agenda dari Admin (`calendar_blocks`) bersifat **pengingat/peringatan** (pegawai tetap diperbolehkan membuat LHP di tanggal tersebut).
   - **Penanda Tanggal (`calendar_plans`)**: Pegawai (untuk diri sendiri) maupun Ketua Tim/Admin (untuk anggota tim, termasuk impor massal Excel `.xlsx` dengan pratinjau di `/api/calendar/plans/import`) dapat menandai tanggal rencana LHP terlebih dahulu tanpa membuat Draft LHP kosong; catatan lokasi yang cocok dengan wilayah Garut otomatis mengisi dropdown Kecamatan & Desa di kuesioner LHP (`/api/wilayah/garut?match=...`); pegawai boleh menggeser/menghapus tandanya sendiri; saat LHP disimpan di tanggal tersebut, tanda rencana otomatis terhapus/terkonversi menjadi LHP.
   - **Alokasi Rentang Kegiatan (`team_allocations`, `team_allocation_users`)**: Ketua Tim/Admin dapat membuat jendela jadwal + kuota target LHP (1, 2, 3+ LHP, opsi ulangi beberapa bulan) untuk kegiatan apa saja (mis. KSA, SPKRT, dll.); tampil sebagai kartu ringkas di atas kalender pegawai dengan progres otomatis (`Belum pilih → Terjadwal → Terpenuhi`).
   - LHP berstatus `FINAL` tetap dapat dibuka & diedit ulang oleh pemiliknya.
3. **Tanda Tangan (Penting)**:
   - Operasional saat ini masih menggunakan **tanda tangan basah** setelah cetak. Fitur TTD digital di `/profile` tidak dipromosikan atau diwajibkan dalam alur utama kecuali user meminta secara eksplisit.
4. **Foto Lapangan, GPS & Offline Queue**:
   - Di bawah setiap foto pada LHP (PDF & Word satuan maupun gabungan) tercetak otomatis: `Desa <Nama>, Kecamatan <Nama>. HH.mm WIB, DD-MM-YY` (zona waktu WIB).
   - Guard akurasi GPS: `MAX_ACCURATE_GPS_METERS = 500` (`src/lib/photo-stamp.ts`). Reverse geocoding via Nominatim + normalisasi 21 Kelurahan resmi Kabupaten Garut (`src/lib/reverse-geocode.ts`), dilakukan sekali saat upload dan disimpan di `location_label`.
   - Saat blank spot/offline, `LiveCameraModal` menyimpan foto ke IndexedDB (`src/lib/offline-photo-queue.ts`) dan otomatis sinkron saat sinyal kembali.
5. **Form Kegiatan, Format Tujuan & Ekspor**:
   - Mendukung form `STANDARD`, `SPKRT_2027` (poin uraian memakai strip `-`, nama KRT opsional, kolom opsional memakai placeholder "boleh dikosongkan"), dan `CUSTOM` (dibuat Admin di `/admin/forms`, punya peringatan keluar jika ada perubahan belum disimpan).
   - Format Tujuan otomatis memuat nama Desa/Kelurahan + Kecamatan (`Desa Cintakarya, Kecamatan Samarang` / `Kelurahan Pataruman, Kecamatan Tarogong Kidul`) memakai helper ringan `src/lib/garut-kelurahan.ts` (21 Kelurahan resmi Kabupaten Garut, aman diimpor di client).
   - Ukuran foto di PDF/Word dijaga tetap (*fixed*) agar Lembar LHP tidak meluber ke halaman 2 (1 LHP = tepat 1 halaman A4).
   - Ekspor gabungan (`/rekap`) mendukung PDF & Word maksimal **25 LHP/file** (lembar LHP saja).
6. **Akun & Impor Excel**:
   - Username dan password minimal **5 karakter**.
   - Impor/ekspor massal pegawai hanya menggunakan **Excel (`.xlsx`)** (tanpa CSV).

---

## 3. Pantangan & Konvensi Teknis Kritis

- **PDF WAJIB di Pages Router**: Jangan pindahkan generator PDF ke App Router. Di `next.config.ts`, pertahankan `serverExternalPackages: ["postgres", "@react-pdf/renderer", "pdfkit"]` dan `outputFileTracingIncludes` untuk `pdfkit/js/standard-fonts` agar tidak error `Cannot load standard font "Helvetica"` di Vercel.
- **Database Pool & Query**:
  - Gunakan singleton `db` dari `src/db/index.ts` (`fetch_types: false`, `max: 10`, `max_lifetime: 300`).
  - Bungkus operasi hapus+sisip dalam `db.transaction()`.
  - Hindari fan-out banyak API paralel bersamaan dari 1 halaman (seperti `/admin` yang sudah digabung menjadi `GET /api/admin/bootstrap`).
  - Batasi konkurensi fetch gambar batch PDF/DOCX dengan `mapWithConcurrency(..., 5, ...)`.
- **Performa Client**:
  - Ambil data user login di client melalui `useCurrentUser()` dari `AppShell.tsx`; jangan memanggil `/api/auth/me` berulang di tiap halaman.
  - Gunakan `?summaryOnly=1` pada `/api/lhps` dan `/api/field-photos` jika hanya butuh hitungan/ringkasan.
- **Keamanan (Hasil Audit Wave 1 & 2)**:
  - Pertahankan validasi CSRF (`Origin === Host`) di `src/middleware.ts` dan header CSP di `next.config.ts` (`'unsafe-eval'` & `ws: wss:` hanya aktif saat `NODE_ENV !== "production"`).
  - `/login` adalah Server Component yang memverifikasi sesi di DB sebelum redirect (mencegah `ERR_TOO_MANY_REDIRECTS` saat sesi dicabut).
  - Validasi upload hanya menerima JPEG/PNG (`src/lib/security.ts`); jaga kontrol akses/anti-IDOR di `/api/media/[...path]`; pertahankan rate limit login berbasis Postgres (`login_attempts`).
  - Jangan pernah menaruh password default hardcoded di kode atau menyertakan `.env.local` ke Git.
- **Migrasi Database**:
  - Jika menambah kolom/tabel di `src/db/schema.ts`, buat skrip migrasi idempoten di `src/db/migrate-*.ts` dan muat environment dengan `dotenv.config({ path: ".env.local" })`.
- **Kebersihan Repo**:
  - Jangan menambahkan dependensi/file non-sistem (seperti `.pptx` sosialisasi) ke repository; file presentasi lokal diabaikan lewat `.gitignore`.

---

## 4. Alur Kerja, Verifikasi & Preferensi User

- **Bahasa**: Gunakan Bahasa Indonesia yang jelas, ramah, dan ringkas.
- **Diskusi Sebelum Eksekusi**: Jika user meminta diskusi atau evaluasi terlebih dahulu, berikan analisis dan rekomendasi best practice tanpa langsung mengubah kode.
- **UI/UX**: Pertahankan gaya minimalis, mobile-first (ramah pegawai senior di HP), serta selalu tampilkan notifikasi toast sukses dan pesan error ramah pengguna (bukan JSON mentah / halaman 500).
- **Verifikasi Wajib**: Setelah mengubah kode TypeScript/React, selalu jalankan `npx tsc --noEmit` (dan uji end-to-end jika mengubah alur utama) sebelum menyatakan selesai.
- **Preferensi Git Commit (Wajib)**: Setiap kali menyarankan user untuk melakukan commit/push, **selalu sertakan perintah siap salin beserta judul commit (`git commit -m "..."`)** agar user tidak perlu memikirkan judul commit sendiri.
