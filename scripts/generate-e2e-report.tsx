import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document as PdfDocument,
  Font,
  Image as PdfImage,
  Page as PdfPage,
  StyleSheet,
  Text as PdfText,
  View as PdfView,
  renderToBuffer,
} from "@react-pdf/renderer";
import {
  AlignmentType,
  BorderStyle,
  Document as DocxDocument,
  ImageRun,
  Packer,
  Paragraph,
  ShadingType,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";

Font.registerHyphenationCallback((word) => [word]);

/* ==================== DATA LAPORAN PENGUJIAN E2E ==================== */

const META = {
  title: "LAPORAN HASIL PENGUJIAN END-TO-END (E2E)",
  subtitle: "SIPANDU — Sistem Informasi Perjalanan Dinas Terpadu",
  org: "Badan Pusat Statistik (BPS) Kabupaten Garut",
  testDate: "22 Desember 2026",
  environment: "Lokal (http://localhost:3000) · Next.js 15 + PostgreSQL Supabase",
  productionUrl: "https://lhp-bpsgarut.vercel.app/",
  browser: "Google Chrome (Desktop 1280x800 & Mobile 390x844, 2x DPR, Touch)",
  developer: "Rifky Maulana Putra",
};

const BUGS_FOUND_AND_FIXED = [
  {
    no: "1",
    severity: "CRITICAL (Dev)",
    title: "Header CSP Memblokir React Hydration di Mode Lokal (next dev)",
    file: "next.config.ts",
    cause:
      "Direktif Content-Security-Policy (script-src 'self' 'unsafe-inline') memblokir eval() yang diperlukan webpack/React Fast Refresh pada next dev (Uncaught EvalError), sehingga tombol Login tidak melakukan submit via React.",
    fix: "Mengaktifkan 'unsafe-eval' dan ws:/wss: khusus saat NODE_ENV !== 'production', sementara mode produksi Vercel tetap menggunakan CSP ketat.",
    retest: "PASS — 0 console error; hydration React normal di seluruh halaman.",
  },
  {
    no: "2",
    severity: "HIGH",
    title: "Panel Admin (/admin) Tertahan Pending 18-70 Detik Akibat 5 Request Paralel",
    file: "src/app/(app)/admin/page.tsx, src/app/api/admin/bootstrap/route.ts, src/db/index.ts",
    cause:
      "Saat /admin dibuka, browser mengirim 5 endpoint /api/admin/* serentak (berlipat ganda menjadi 10 di React StrictMode), menyebabkan antrean pool koneksi Supabase (postgres.js) tertahan hingga 18-70 detik dan seluruh tab tampil kosong (0).",
    fix: "Mengkonsolidasikan 5 endpoint menjadi 1 endpoint tunggal GET /api/admin/bootstrap (1x cek sesi, nol duplikasi query team_members) + AbortController di client + penyetelan pool postgres.js (fetch_types: false, max: 10, max_lifetime: 300).",
    retest:
      "PASS — GET /api/admin/bootstrap selesai HTTP 200 dalam ~1-2 detik tanpa request menggantung; seluruh 4 tab Admin terisi penuh (Pegawai 43, Tim 2, Penanda 1, Pengaturan).",
  },
  {
    no: "3",
    severity: "LOW (A11y)",
    title: "Atribut Label/ID Form & Aksesibilitas Kanvas Tanda Tangan",
    file: "src/components/LoginForm.tsx, src/app/(app)/profile/page.tsx",
    cause:
      "Chrome DevTools mendeteksi input form belum memiliki atribut id/htmlFor/autoComplete dan elemen <canvas> tanda tangan belum memiliki role/aria-label.",
    fix: "Menambahkan id, name, htmlFor, autoComplete pada form Login & Profil serta role='img' aria-label='Kanvas Tanda Tangan Digital' pada <canvas>.",
    retest:
      "PASS — 0 DevTools issue pada /login; kanvas tanda tangan terdeteksi & berhasil menyimpan coretan via POST /api/profile/signature (HTTP 200).",
  },
];

interface TestCaseRow {
  id: string;
  category: string;
  scenario: string;
  result: string;
  status: "PASS";
}

const TEST_CASES: TestCaseRow[] = [
  {
    id: "TC-01",
    category: "Autentikasi",
    scenario: "Akses /dashboard tanpa login (unauthenticated)",
    result: "Dialihkan (redirect) bersih ke halaman /login (HTTP 200).",
    status: "PASS",
  },
  {
    id: "TC-02",
    category: "Validasi Input",
    scenario: "Submit form login dalam keadaan kosong",
    result: "Diblokir validasi native required; 0 request terkirim ke server.",
    status: "PASS",
  },
  {
    id: "TC-03",
    category: "Validasi Input",
    scenario: "Login dengan password salah (e2e.pegawai / wrongpass)",
    result:
      "POST /api/auth/login mengembalikan HTTP 401 dan pesan 'Username atau password salah'.",
    status: "PASS",
  },
  {
    id: "TC-04",
    category: "Autentikasi",
    scenario: "Login valid sebagai PEGAWAI & verifikasi Beranda",
    result:
      "HTTP 200 -> /dashboard; sapaan, 3 KPI, banner 5 detik, & Menu Utama tampil; menu Admin/Monitoring tersembunyi.",
    status: "PASS",
  },
  {
    id: "TC-05",
    category: "RBAC",
    scenario: "Pegawai mencoba membuka langsung /admin",
    result: "Ditolak & langsung diarahkan kembali ke /dashboard.",
    status: "PASS",
  },
  {
    id: "TC-06",
    category: "RBAC",
    scenario: "Pegawai mengakses API terproteksi (/api/admin/users, /api/admin/bootstrap)",
    result: "Keduanya ditolak dengan HTTP 403 ({ error: 'Forbidden' }).",
    status: "PASS",
  },
  {
    id: "TC-07",
    category: "RBAC",
    scenario: "Pegawai mengakses API monitoring (/api/monitoring, /api/calendar/team)",
    result: "Keduanya ditolak dengan HTTP 403 dengan pesan akses khusus Ketua Tim/Pimpinan/Admin.",
    status: "PASS",
  },
  {
    id: "TC-08",
    category: "Validasi Input",
    scenario: "Parameter tidak valid pada /api/calendar/check (excludeLhpId=invalid-uuid & date=bad-date)",
    result: "Keduanya mengembalikan HTTP 400 dengan pesan validasi jelas (bebas error 500 Postgres).",
    status: "PASS",
  },
  {
    id: "TC-09",
    category: "Profil & TTD",
    scenario: "Muat /profile instan & uji ganti password tidak valid ('123' tanpa password lama)",
    result: "Halaman tampil instan (0ms dari context); PATCH /api/profile menolak dengan HTTP 400 + toast error.",
    status: "PASS",
  },
  {
    id: "TC-10",
    category: "Profil & TTD",
    scenario: "Perbarui Jabatan & simpan coretan tanda tangan digital di kanvas",
    result:
      "PATCH /api/profile HTTP 200; POST /api/profile/signature HTTP 200; gambar TTD aktif tampil dari /api/media/signatures/...",
    status: "PASS",
  },
  {
    id: "TC-11",
    category: "Bank Foto",
    scenario: "Buka /photos & aktifkan modal Kamera Lapangan (LiveCameraModal)",
    result:
      "Modal terbuka menampilkan bar status GPS + tombol 'Segarkan GPS' & fallback ramah tanpa JS error.",
    status: "PASS",
  },
  {
    id: "TC-12",
    category: "Validasi Input",
    scenario: "Simpan LHP baru dengan kolom Tujuan kosong (/lhp/new)",
    result: "Muncul pesan validasi 'Tujuan perjalanan dinas wajib diisi.' tanpa crash.",
    status: "PASS",
  },
  {
    id: "TC-13",
    category: "LHP & Ekspor",
    scenario: "Buat & finalisasi LHP valid (2026-12-28, Desa Cintakarya, Kec. Samarang)",
    result:
      "POST /api/lhps HTTP 201 -> redirect /lhp/[id]?saved=final; Panel Unduh Spotlight & toast sukses tampil.",
    status: "PASS",
  },
  {
    id: "TC-14",
    category: "LHP & Ekspor",
    scenario: "Unduh PDF & Word (.docx) satuan dari LHP final",
    result:
      "GET /api/lhps/[id]/pdf HTTP 200 (application/pdf) & GET /api/lhps/[id]/docx HTTP 200 (wordprocessingml).",
    status: "PASS",
  },
  {
    id: "TC-15",
    category: "Aturan Bisnis",
    scenario: "Coba buat LHP kedua pada tanggal yang sama (2026-12-28)",
    result:
      "Muncul peringatan merah 'Tanggal Tidak Dapat Digunakan' (1 hari = 1 LHP) dan tombol simpan terkunci.",
    status: "PASS",
  },
  {
    id: "TC-16",
    category: "Rekap Gabungan",
    scenario: "Buka /rekap sebagai Pegawai & ekspor gabungan PDF + Word",
    result:
      "Tab 'LHP Tim' tersembunyi; POST /api/lhps/batch-pdf HTTP 200 & POST /api/lhps/batch-docx HTTP 200.",
    status: "PASS",
  },
  {
    id: "TC-17",
    category: "Kalender",
    scenario: "Buka /calendar sebagai Pegawai & klik tanggal 28 (Desktop)",
    result:
      "Tab 'Kalender Tim' tersembunyi; Floating Card Modal terbuka menampilkan rincian LHP + tombol unduh.",
    status: "PASS",
  },
  {
    id: "TC-18",
    category: "Responsif Mobile",
    scenario: "Uji viewport Mobile 390x844 pada /dashboard, /photos, /rekap, /calendar",
    result:
      "Bottom bar 5 menu rapi tanpa tumpang tindih; 0 horizontal overflow; tap tanggal 28 membuka Bottom Sheet.",
    status: "PASS",
  },
  {
    id: "TC-19",
    category: "Autentikasi",
    scenario: "Logout Pegawai & login sebagai ADMIN + buka /login saat sudah login",
    result:
      "Logout bersih ke /login; login Admin HTTP 200; akses /login saat aktif langsung redirect ke /dashboard (bebas loop).",
    status: "PASS",
  },
  {
    id: "TC-20",
    category: "Panel Admin",
    scenario: "Buka /admin & telusuri seluruh 4 tab (Pegawai, Tim, Penanda, Pengaturan)",
    result:
      "GET /api/admin/bootstrap HTTP 200 (~1-2 dtk); seluruh 4 tab terisi penuh tanpa request menggantung.",
    status: "PASS",
  },
  {
    id: "TC-21",
    category: "Form Builder",
    scenario: "Buka Perpustakaan Template Form (/admin/forms)",
    result: "GET /api/admin/form-templates HTTP 200; halaman tampil rapi dengan 0 console/network error.",
    status: "PASS",
  },
  {
    id: "TC-22",
    category: "Monitoring & Tim",
    scenario: "Buka tab 'LHP Tim' (/rekap) & tab 'Kalender Tim' (/calendar) sebagai Admin",
    result: "Keduanya tampil lengkap (12 LHP tim & 11 LHP kalender bulan berjalan) dengan HTTP 200.",
    status: "PASS",
  },
  {
    id: "TC-23",
    category: "Monitoring Peta",
    scenario: "Buka /monitoring sebagai Admin",
    result:
      "Peta Leaflet + tile OpenStreetMap + titik GPS Garut + tabel monitoring tampil rapi; 0 console/network error.",
    status: "PASS",
  },
  {
    id: "TC-24",
    category: "Kualitas Teknis",
    scenario: "Pemeriksaan Console, Network DevTools, & TypeScript (npx tsc --noEmit)",
    result:
      "0 unexpected JS console error, 0 unexpected HTTP 4xx/5xx, 0 pending request, & npx tsc --noEmit lulus (0 error).",
    status: "PASS",
  },
];

/* ==================== GENERATOR PDF (@react-pdf/renderer) ==================== */

const C = {
  navy: "#0F4C81",
  navyDark: "#0B355C",
  sky: "#0284C7",
  skySoft: "#F0F9FF",
  skyBorder: "#BAE6FD",
  green: "#15803D",
  greenSoft: "#ECFDF5",
  greenBorder: "#A7F3D0",
  amber: "#B45309",
  amberSoft: "#FFFBEB",
  amberBorder: "#FDE68A",
  rose: "#BE123C",
  roseSoft: "#FFF1F2",
  slate900: "#0F172A",
  slate700: "#334155",
  slate500: "#64748B",
  slate400: "#94A3B8",
  slate200: "#E2E8F0",
  slate100: "#F1F5F9",
  slate50: "#F8FAFC",
  white: "#FFFFFF",
};

const pdfStyles = StyleSheet.create({
  page: {
    fontFamily: "Helvetica",
    fontSize: 8.8,
    color: C.slate700,
    backgroundColor: C.white,
    paddingTop: 28,
    paddingBottom: 34,
    paddingHorizontal: 36,
  },
  headerBand: {
    backgroundColor: C.navy,
    borderRadius: 10,
    paddingVertical: 14,
    paddingHorizontal: 18,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 14.5,
    color: C.white,
    marginBottom: 3,
  },
  headerSub: {
    fontSize: 9,
    color: "#BAE6FD",
  },
  logoWrap: {
    backgroundColor: C.white,
    borderRadius: 8,
    paddingVertical: 5,
    paddingHorizontal: 8,
  },
  logoImg: {
    height: 26,
    objectFit: "contain",
  },
  metaGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    backgroundColor: C.slate50,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 12,
    marginBottom: 12,
  },
  metaItem: {
    width: "50%",
    marginBottom: 4,
    paddingRight: 8,
  },
  metaLabel: {
    fontSize: 7.2,
    fontFamily: "Helvetica-Bold",
    color: C.slate500,
    textTransform: "uppercase",
  },
  metaValue: {
    fontSize: 8.5,
    color: C.slate900,
    marginTop: 1,
  },
  kpiRow: {
    flexDirection: "row",
    gap: 8,
    marginBottom: 14,
  },
  kpiCard: {
    flex: 1,
    borderWidth: 1,
    borderColor: C.slate200,
    borderTopWidth: 3,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 10,
    backgroundColor: C.white,
  },
  kpiNum: {
    fontFamily: "Helvetica-Bold",
    fontSize: 15,
    color: C.slate900,
  },
  kpiLabel: {
    fontSize: 7.5,
    color: C.slate500,
    marginTop: 2,
  },
  sectionTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 10.5,
    color: C.navy,
    borderBottomWidth: 1.2,
    borderBottomColor: C.skyBorder,
    paddingBottom: 3,
    marginTop: 6,
    marginBottom: 8,
  },
  paragraph: {
    fontSize: 8.6,
    lineHeight: 1.42,
    color: C.slate700,
    marginBottom: 6,
  },
  table: {
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 6,
    overflow: "hidden",
    marginBottom: 10,
  },
  tHead: {
    flexDirection: "row",
    backgroundColor: C.navy,
    paddingVertical: 5,
    paddingHorizontal: 6,
  },
  tHeadText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.8,
    color: C.white,
  },
  tRow: {
    flexDirection: "row",
    borderTopWidth: 0.7,
    borderTopColor: C.slate200,
    paddingVertical: 4.5,
    paddingHorizontal: 6,
    alignItems: "flex-start",
  },
  tRowAlt: {
    backgroundColor: C.slate50,
  },
  cellText: {
    fontSize: 7.7,
    lineHeight: 1.32,
    color: C.slate700,
  },
  cellBold: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7.7,
    lineHeight: 1.32,
    color: C.slate900,
  },
  passBadge: {
    backgroundColor: C.greenSoft,
    borderWidth: 0.7,
    borderColor: C.greenBorder,
    borderRadius: 999,
    paddingVertical: 1.5,
    paddingHorizontal: 5,
    alignSelf: "center",
  },
  passBadgeText: {
    fontFamily: "Helvetica-Bold",
    fontSize: 7,
    color: C.green,
  },
  bugCard: {
    borderWidth: 1,
    borderColor: C.slate200,
    borderLeftWidth: 3.5,
    borderRadius: 7,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 7,
    backgroundColor: C.white,
  },
  bugHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 3,
  },
  bugTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.6,
    color: C.slate900,
    flex: 1,
    paddingRight: 8,
  },
  sevPill: {
    borderRadius: 999,
    paddingVertical: 1.5,
    paddingHorizontal: 6,
    fontSize: 7,
    fontFamily: "Helvetica-Bold",
  },
  bugLine: {
    fontSize: 7.8,
    lineHeight: 1.35,
    color: C.slate700,
    marginBottom: 2,
  },
  callout: {
    backgroundColor: C.greenSoft,
    borderWidth: 1,
    borderColor: C.greenBorder,
    borderRadius: 8,
    paddingVertical: 9,
    paddingHorizontal: 12,
    marginTop: 4,
    marginBottom: 10,
  },
  calloutTitle: {
    fontFamily: "Helvetica-Bold",
    fontSize: 8.8,
    color: C.green,
    marginBottom: 3,
  },
  calloutText: {
    fontSize: 8.2,
    lineHeight: 1.4,
    color: C.slate700,
  },
  signBox: {
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.slate200,
    paddingTop: 10,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "flex-end",
  },
  footer: {
    position: "absolute",
    bottom: 14,
    left: 36,
    right: 36,
    borderTopWidth: 0.7,
    borderTopColor: C.slate200,
    paddingTop: 5,
    flexDirection: "row",
    justifyContent: "space-between",
    fontSize: 7.3,
    color: C.slate400,
  },
});

function buildPdfDocument(logoDataUri: string | null) {
  const firstBatch = TEST_CASES.slice(0, 12);
  const secondBatch = TEST_CASES.slice(12);

  const renderFooter = (pageNum: number, total: number) => (
    <PdfView style={pdfStyles.footer} fixed>
      <PdfText>
        Laporan Pengujian End-to-End (E2E) SIPANDU · BPS Kabupaten Garut
      </PdfText>
      <PdfText>
        Halaman {pageNum} dari {total}
      </PdfText>
    </PdfView>
  );

  const renderTestTable = (rows: TestCaseRow[]) => (
    <PdfView style={pdfStyles.table}>
      <PdfView style={pdfStyles.tHead}>
        <PdfText style={[pdfStyles.tHeadText, { width: 38 }]}>Kode</PdfText>
        <PdfText style={[pdfStyles.tHeadText, { width: 78 }]}>Modul</PdfText>
        <PdfText style={[pdfStyles.tHeadText, { width: 170 }]}>
          Skenario Pengujian
        </PdfText>
        <PdfText style={[pdfStyles.tHeadText, { flex: 1 }]}>
          Hasil Aktual Terverifikasi
        </PdfText>
        <PdfText
          style={[pdfStyles.tHeadText, { width: 42, textAlign: "center" }]}
        >
          Status
        </PdfText>
      </PdfView>
      {rows.map((r, idx) => (
        <PdfView
          key={r.id}
          style={[pdfStyles.tRow, idx % 2 === 1 ? pdfStyles.tRowAlt : {}]}
          wrap={false}
        >
          <PdfText style={[pdfStyles.cellBold, { width: 38 }]}>{r.id}</PdfText>
          <PdfText style={[pdfStyles.cellBold, { width: 78, color: C.navy }]}>
            {r.category}
          </PdfText>
          <PdfText style={[pdfStyles.cellText, { width: 170, paddingRight: 6 }]}>
            {r.scenario}
          </PdfText>
          <PdfText style={[pdfStyles.cellText, { flex: 1, paddingRight: 6 }]}>
            {r.result}
          </PdfText>
          <PdfView style={{ width: 42, alignItems: "center" }}>
            <PdfView style={pdfStyles.passBadge}>
              <PdfText style={pdfStyles.passBadgeText}>{r.status}</PdfText>
            </PdfView>
          </PdfView>
        </PdfView>
      ))}
    </PdfView>
  );

  return (
    <PdfDocument title="Laporan Pengujian E2E SIPANDU — BPS Kabupaten Garut">
      {/* HALAMAN 1: RINGKASAN EKSEKUTIF + BUG DITEMUKAN & DIPERBAIKI */}
      <PdfPage size="A4" style={pdfStyles.page}>
        <PdfView style={pdfStyles.headerBand}>
          <PdfView style={{ flex: 1, paddingRight: 12 }}>
            <PdfText style={pdfStyles.headerTitle}>{META.title}</PdfText>
            <PdfText style={pdfStyles.headerSub}>
              {META.subtitle} · {META.org}
            </PdfText>
          </PdfView>
          {logoDataUri ? (
            <PdfView style={pdfStyles.logoWrap}>
              <PdfImage src={logoDataUri} style={pdfStyles.logoImg} />
            </PdfView>
          ) : null}
        </PdfView>

        <PdfView style={pdfStyles.metaGrid}>
          <PdfView style={pdfStyles.metaItem}>
            <PdfText style={pdfStyles.metaLabel}>Tanggal Pengujian</PdfText>
            <PdfText style={pdfStyles.metaValue}>{META.testDate}</PdfText>
          </PdfView>
          <PdfView style={pdfStyles.metaItem}>
            <PdfText style={pdfStyles.metaLabel}>URL Produksi</PdfText>
            <PdfText style={pdfStyles.metaValue}>{META.productionUrl}</PdfText>
          </PdfView>
          <PdfView style={pdfStyles.metaItem}>
            <PdfText style={pdfStyles.metaLabel}>Lingkungan Uji</PdfText>
            <PdfText style={pdfStyles.metaValue}>{META.environment}</PdfText>
          </PdfView>
          <PdfView style={pdfStyles.metaItem}>
            <PdfText style={pdfStyles.metaLabel}>Browser & Viewport</PdfText>
            <PdfText style={pdfStyles.metaValue}>{META.browser}</PdfText>
          </PdfView>
        </PdfView>

        <PdfView style={pdfStyles.kpiRow}>
          <PdfView style={[pdfStyles.kpiCard, { borderTopColor: C.green }]}>
            <PdfText style={[pdfStyles.kpiNum, { color: C.green }]}>
              24 / 24
            </PdfText>
            <PdfText style={pdfStyles.kpiLabel}>Skenario E2E Lulus (100%)</PdfText>
          </PdfView>
          <PdfView style={[pdfStyles.kpiCard, { borderTopColor: C.amber }]}>
            <PdfText style={[pdfStyles.kpiNum, { color: C.amber }]}>
              3 / 3
            </PdfText>
            <PdfText style={pdfStyles.kpiLabel}>Bug Diperbaiki & Diuji Ulang</PdfText>
          </PdfView>
          <PdfView style={[pdfStyles.kpiCard, { borderTopColor: C.sky }]}>
            <PdfText style={[pdfStyles.kpiNum, { color: C.sky }]}>0</PdfText>
            <PdfText style={pdfStyles.kpiLabel}>Console & Network Error</PdfText>
          </PdfView>
          <PdfView style={[pdfStyles.kpiCard, { borderTopColor: C.navy }]}>
            <PdfText style={[pdfStyles.kpiNum, { color: C.navy }]}>2</PdfText>
            <PdfText style={pdfStyles.kpiLabel}>Viewport (Desktop & Mobile)</PdfText>
          </PdfView>
        </PdfView>

        <PdfText style={pdfStyles.sectionTitle}>
          1. Ringkasan Eksekutif & Cakupan Pengujian
        </PdfText>
        <PdfText style={pdfStyles.paragraph}>
          Pengujian End-to-End (E2E) dilakukan langsung melalui peramban Chrome pada
          aplikasi SIPANDU versi lokal yang terhubung ke PostgreSQL & Storage
          Supabase. Pengujian mencakup seluruh alur kritis aplikasi: autentikasi,
          validasi input kosong/tidak valid, pembatasan hak akses (RBAC) antara
          peran Pegawai dan Admin, profil & kanvas tanda tangan digital, Bank Foto
          & Kamera GPS, pembuatan LHP, aturan 1 hari = 1 LHP, ekspor PDF & Word
          (satuan maupun gabungan), Kalender Desktop & Bottom Sheet Mobile, Panel
          Admin, Form Builder, serta Monitoring Peta Leaflet.
        </PdfText>

        <PdfText style={pdfStyles.sectionTitle}>
          2. Bug Nyata yang Ditemukan Saat Pengujian, Perbaikan & Hasil Uji Ulang
        </PdfText>
        {BUGS_FOUND_AND_FIXED.map((b) => {
          const borderCol =
            b.no === "1" ? C.rose : b.no === "2" ? C.amber : C.sky;
          const badgeBg =
            b.no === "1" ? C.roseSoft : b.no === "2" ? C.amberSoft : C.skySoft;
          return (
            <PdfView
              key={b.no}
              style={[pdfStyles.bugCard, { borderLeftColor: borderCol }]}
              wrap={false}
            >
              <PdfView style={pdfStyles.bugHeader}>
                <PdfText style={pdfStyles.bugTitle}>
                  Bug #{b.no}: {b.title}
                </PdfText>
                <PdfText
                  style={[
                    pdfStyles.sevPill,
                    { backgroundColor: badgeBg, color: borderCol },
                  ]}
                >
                  {b.severity}
                </PdfText>
              </PdfView>
              <PdfText style={pdfStyles.bugLine}>
                <PdfText style={{ fontFamily: "Helvetica-Bold" }}>File: </PdfText>
                {b.file}
              </PdfText>
              <PdfText style={pdfStyles.bugLine}>
                <PdfText style={{ fontFamily: "Helvetica-Bold" }}>
                  Penyebab:{" "}
                </PdfText>
                {b.cause}
              </PdfText>
              <PdfText style={pdfStyles.bugLine}>
                <PdfText style={{ fontFamily: "Helvetica-Bold" }}>
                  Perbaikan:{" "}
                </PdfText>
                {b.fix}
              </PdfText>
              <PdfText style={[pdfStyles.bugLine, { color: C.green }]}>
                <PdfText style={{ fontFamily: "Helvetica-Bold", color: C.green }}>
                  Hasil Uji Ulang:{" "}
                </PdfText>
                {b.retest}
              </PdfText>
            </PdfView>
          );
        })}

        {renderFooter(1, 3)}
      </PdfPage>

      {/* HALAMAN 2: MATRIKS PENGUJIAN (TC-01 s.d. TC-12) */}
      <PdfPage size="A4" style={pdfStyles.page}>
        <PdfText style={[pdfStyles.sectionTitle, { marginTop: 0 }]}>
          3. Matriks Hasil Pengujian End-to-End (Bagian 1: TC-01 s.d. TC-12)
        </PdfText>
        <PdfText style={pdfStyles.paragraph}>
          Seluruh pengujian berikut dieksekusi pada sesi browser bersih menggunakan
          akun uji terisolasi (e2e.pegawai & e2e.admin) dengan pemantauan langsung
          pada DevTools Console dan Network tab.
        </PdfText>
        {renderTestTable(firstBatch)}
        {renderFooter(2, 3)}
      </PdfPage>

      {/* HALAMAN 3: MATRIKS PENGUJIAN (TC-13 s.d. TC-24) + KESIMPULAN */}
      <PdfPage size="A4" style={pdfStyles.page}>
        <PdfText style={[pdfStyles.sectionTitle, { marginTop: 0 }]}>
          4. Matriks Hasil Pengujian End-to-End (Bagian 2: TC-13 s.d. TC-24)
        </PdfText>
        {renderTestTable(secondBatch)}

        <PdfText style={pdfStyles.sectionTitle}>
          5. Pembersihan Data Uji & Kesimpulan Kesiapan Produksi
        </PdfText>
        <PdfView style={pdfStyles.callout} wrap={false}>
          <PdfText style={pdfStyles.calloutTitle}>
            STATUS AKHIR: SIAP DEPLOY KE PRODUKSI (VERCEL)
          </PdfText>
          <PdfText style={pdfStyles.calloutText}>
            Seluruh 24 skenario pengujian (fungsional, validasi input kosong &
            tidak valid, kontrol hak akses RBAC, ekspor PDF/Word satuan & gabungan,
            tampilan Desktop 1280x800 & Mobile 390x844, serta pemeriksaan Console &
            Network) telah terbukti LULUS 100% setelah perbaikan bug CSP dev dan
            konsolidasi /api/admin/bootstrap. Seluruh data uji sementara (akun
            e2e.admin, e2e.pegawai, LHP uji 2026-12-28, tanda tangan uji di
            Supabase Storage, serta log uji) telah dihapus bersih dari database.
          </PdfText>
        </PdfView>

        <PdfView style={pdfStyles.signBox} wrap={false}>
          <PdfView>
            <PdfText style={{ fontSize: 8, color: C.slate500 }}>
              Kompilasi TypeScript: npx tsc --noEmit (0 error)
            </PdfText>
            <PdfText style={{ fontSize: 8, color: C.slate500, marginTop: 2 }}>
              Migrasi Database: migrate-photo-location & migrate-audit-wave12
              (Aktif di Supabase)
            </PdfText>
          </PdfView>
          <PdfView style={{ alignItems: "flex-end" }}>
            <PdfText style={{ fontSize: 8, color: C.slate500 }}>
              Garut, {META.testDate}
            </PdfText>
            <PdfText
              style={{
                fontFamily: "Helvetica-Bold",
                fontSize: 9,
                color: C.slate900,
                marginTop: 4,
              }}
            >
              {META.developer}
            </PdfText>
            <PdfText style={{ fontSize: 7.8, color: C.slate500 }}>
              Pengembang SIPANDU · BPS Kabupaten Garut
            </PdfText>
          </PdfView>
        </PdfView>

        {renderFooter(3, 3)}
      </PdfPage>
    </PdfDocument>
  );
}

/* ==================== GENERATOR WORD (.docx) ==================== */

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: "CBD5E1",
};

const ALL_BORDERS = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

function run(
  text: string,
  opts?: { bold?: boolean; size?: number; color?: string; italics?: boolean }
) {
  return new TextRun({
    text,
    font: "Calibri",
    bold: opts?.bold ?? false,
    italics: opts?.italics ?? false,
    size: opts?.size ?? 20,
    color: opts?.color ?? "1E293B",
  });
}

function sectionHeading(text: string): Paragraph {
  return new Paragraph({
    spacing: { before: 240, after: 110 },
    border: {
      bottom: { style: BorderStyle.SINGLE, size: 8, color: "0284C7" },
    },
    children: [run(text, { bold: true, size: 24, color: "0F4C81" })],
  });
}

async function buildDocxBuffer(logoBuf: Buffer | null): Promise<Buffer> {
  const cellPad = { top: 80, bottom: 80, left: 110, right: 110 };

  // Tabel Metadata
  const metaTable = new Table({
    width: { size: 9640, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [2600, 7040],
    rows: [
      ["Tanggal Pengujian", META.testDate],
      ["Aplikasi & Instansi", `${META.subtitle} — ${META.org}`],
      ["Lingkungan Pengujian", META.environment],
      ["URL Produksi", META.productionUrl],
      ["Browser & Viewport", META.browser],
      ["Hasil Keseluruhan", "24 / 24 Skenario LULUS (100% PASS) · 3 Bug Diperbaiki & Diuji Ulang · 0 Console/Network Error"],
    ].map(([label, val], idx) =>
      new TableRow({
        children: [
          new TableCell({
            width: { size: 2600, type: WidthType.DXA },
            margins: cellPad,
            borders: ALL_BORDERS,
            shading: { type: ShadingType.CLEAR, fill: "F1F5F9" },
            children: [
              new Paragraph({ children: [run(label, { bold: true, size: 19, color: "0F4C81" })] }),
            ],
          }),
          new TableCell({
            width: { size: 7040, type: WidthType.DXA },
            margins: cellPad,
            borders: ALL_BORDERS,
            shading: {
              type: ShadingType.CLEAR,
              fill: idx === 5 ? "ECFDF5" : "FFFFFF",
            },
            children: [
              new Paragraph({
                children: [
                  run(val, {
                    bold: idx === 5,
                    size: 19,
                    color: idx === 5 ? "15803D" : "1E293B",
                  }),
                ],
              }),
            ],
          }),
        ],
      })
    ),
  });

  // Tabel Bug Ditemukan & Diperbaiki
  const bugTable = new Table({
    width: { size: 9640, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [540, 1300, 2500, 2900, 2400],
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          ["No", 540],
          ["Tingkat", 1300],
          ["Temuan & Lokasi File", 2500],
          ["Penyebab & Perbaikan", 2900],
          ["Bukti Uji Ulang", 2400],
        ].map(([h, w]) =>
          new TableCell({
            width: { size: w as number, type: WidthType.DXA },
            margins: cellPad,
            borders: ALL_BORDERS,
            shading: { type: ShadingType.CLEAR, fill: "0F4C81" },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                children: [run(h as string, { bold: true, size: 18, color: "FFFFFF" })],
              }),
            ],
          })
        ),
      }),
      ...BUGS_FOUND_AND_FIXED.map((b, i) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 540, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [run(b.no, { bold: true, size: 18 })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 1300, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [
                new Paragraph({
                  children: [
                    run(b.severity, {
                      bold: true,
                      size: 17,
                      color: b.no === "1" ? "BE123C" : b.no === "2" ? "B45309" : "0284C7",
                    }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2500, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [
                new Paragraph({
                  spacing: { after: 40 },
                  children: [run(b.title, { bold: true, size: 18 })],
                }),
                new Paragraph({
                  children: [run(`File: ${b.file}`, { size: 16, italics: true, color: "475569" })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2900, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [
                new Paragraph({
                  spacing: { after: 40 },
                  children: [
                    run("Penyebab: ", { bold: true, size: 17 }),
                    run(b.cause, { size: 17 }),
                  ],
                }),
                new Paragraph({
                  children: [
                    run("Perbaikan: ", { bold: true, size: 17 }),
                    run(b.fix, { size: 17 }),
                  ],
                }),
              ],
            }),
            new TableCell({
              width: { size: 2400, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: "ECFDF5" },
              children: [
                new Paragraph({
                  children: [run(b.retest, { bold: true, size: 17, color: "15803D" })],
                }),
              ],
            }),
          ],
        })
      ),
    ],
  });

  // Tabel 24 Skenario E2E
  const matrixTable = new Table({
    width: { size: 9640, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [820, 1420, 3150, 3400, 850],
    rows: [
      new TableRow({
        tableHeader: true,
        children: [
          ["Kode", 820],
          ["Modul", 1420],
          ["Skenario Pengujian", 3150],
          ["Hasil Aktual Terverifikasi", 3400],
          ["Status", 850],
        ].map(([h, w]) =>
          new TableCell({
            width: { size: w as number, type: WidthType.DXA },
            margins: cellPad,
            borders: ALL_BORDERS,
            shading: { type: ShadingType.CLEAR, fill: "0F4C81" },
            verticalAlign: VerticalAlign.CENTER,
            children: [
              new Paragraph({
                alignment: h === "Status" ? AlignmentType.CENTER : AlignmentType.LEFT,
                children: [run(h as string, { bold: true, size: 18, color: "FFFFFF" })],
              }),
            ],
          })
        ),
      }),
      ...TEST_CASES.map((tc, i) =>
        new TableRow({
          children: [
            new TableCell({
              width: { size: 820, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [new Paragraph({ children: [run(tc.id, { bold: true, size: 17 })] })],
            }),
            new TableCell({
              width: { size: 1420, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [
                new Paragraph({
                  children: [run(tc.category, { bold: true, size: 17, color: "0F4C81" })],
                }),
              ],
            }),
            new TableCell({
              width: { size: 3150, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [new Paragraph({ children: [run(tc.scenario, { size: 17 })] })],
            }),
            new TableCell({
              width: { size: 3400, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: i % 2 === 1 ? "F8FAFC" : "FFFFFF" },
              children: [new Paragraph({ children: [run(tc.result, { size: 17 })] })],
            }),
            new TableCell({
              width: { size: 850, type: WidthType.DXA },
              margins: cellPad,
              borders: ALL_BORDERS,
              shading: { type: ShadingType.CLEAR, fill: "ECFDF5" },
              verticalAlign: VerticalAlign.CENTER,
              children: [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  children: [run(tc.status, { bold: true, size: 17, color: "15803D" })],
                }),
              ],
            }),
          ],
        })
      ),
    ],
  });

  const doc = new DocxDocument({
    sections: [
      {
        properties: {
          page: {
            size: { width: 11907, height: 16840 },
            margin: { top: 960, right: 1100, bottom: 960, left: 1100 },
          },
        },
        children: [
          ...(logoBuf
            ? [
                new Paragraph({
                  alignment: AlignmentType.CENTER,
                  spacing: { after: 120 },
                  children: [
                    new ImageRun({
                      data: logoBuf,
                      type: "png",
                      transformation: { width: 210, height: 58 },
                    }),
                  ],
                }),
              ]
            : []),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 60 },
            children: [run(META.title, { bold: true, size: 30, color: "0F4C81" })],
          }),
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 220 },
            children: [
              run(`${META.subtitle} · ${META.org}`, {
                size: 21,
                color: "475569",
              }),
            ],
          }),
          metaTable,
          sectionHeading("1. Ringkasan Eksekutif & Cakupan Pengujian"),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 120, line: 276 },
            children: [
              run(
                "Pengujian End-to-End (E2E) dilaksanakan langsung menggunakan peramban Chrome pada server aplikasi lokal (http://localhost:3000) yang terhubung ke database PostgreSQL & Storage Supabase. Pengujian meliputi seluruh fitur utama dan pembaruan terbaru: autentikasi, validasi input kosong & tidak valid, kontrol hak akses (RBAC) Pegawai vs Admin, profil & kanvas tanda tangan digital, Bank Foto & indikator akurasi GPS, pembuatan LHP + aturan 1 hari = 1 LHP, ekspor PDF & Word satuan maupun gabungan, Kalender Popup Desktop & Bottom Sheet Mobile, Panel Admin, Template Form Builder, serta Monitoring Peta Leaflet.",
                { size: 20 }
              ),
            ],
          }),
          sectionHeading("2. Bug yang Ditemukan Saat E2E, Perbaikan & Bukti Uji Ulang"),
          bugTable,
          sectionHeading("3. Matriks Hasil Pengujian End-to-End (24 Skenario)"),
          matrixTable,
          sectionHeading("4. Pembersihan Data Uji & Kesimpulan"),
          new Paragraph({
            alignment: AlignmentType.JUSTIFIED,
            spacing: { after: 140, line: 276 },
            children: [
              run(
                "Berdasarkan hasil eksekusi pengujian dan pengujian ulang setelah perbaikan, seluruh 24 skenario pengujian dinyatakan LULUS 100% (PASS) dengan 0 unexpected browser console error, 0 unexpected network error (>=400), 0 request menggantung, serta lulus kompilasi TypeScript (npx tsc --noEmit: 0 error). Seluruh akun uji sementara (e2e.admin, e2e.pegawai), LHP uji tanggal 2026-12-28, tanda tangan uji di Supabase Storage, dan log terkait telah dibersihkan dari database sehingga aplikasi siap di-deploy ke produksi (https://lhp-bpsgarut.vercel.app/).",
                { size: 20 }
              ),
            ],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { before: 240, after: 40 },
            children: [run(`Garut, ${META.testDate}`, { size: 20, color: "475569" })],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            spacing: { after: 20 },
            children: [run(META.developer, { bold: true, size: 22, color: "0F172A" })],
          }),
          new Paragraph({
            alignment: AlignmentType.RIGHT,
            children: [
              run("Pengembang SIPANDU · BPS Kabupaten Garut", {
                size: 19,
                color: "64748B",
              }),
            ],
          }),
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

async function main() {
  const logoPath = path.join(process.cwd(), "public", "sipandu-logo-horizontal.png");
  const logoBuf = fs.existsSync(logoPath) ? fs.readFileSync(logoPath) : null;
  const logoDataUri = logoBuf
    ? `data:image/png;base64,${logoBuf.toString("base64")}`
    : null;

  const [pdfBuffer, docxBuffer] = await Promise.all([
    renderToBuffer(buildPdfDocument(logoDataUri)),
    buildDocxBuffer(logoBuf),
  ]);

  const pdfOut = path.join(
    process.cwd(),
    "Laporan_Pengujian_E2E_SIPANDU_BPS_Garut.pdf"
  );
  const docxOut = path.join(
    process.cwd(),
    "Laporan_Pengujian_E2E_SIPANDU_BPS_Garut.docx"
  );

  fs.writeFileSync(pdfOut, pdfBuffer);
  fs.writeFileSync(docxOut, docxBuffer);

  console.log(
    `PDF dibuat: ${pdfOut} (${Math.round(pdfBuffer.length / 1024)} KB)`
  );
  console.log(
    `Word dibuat: ${docxOut} (${Math.round(docxBuffer.length / 1024)} KB)`
  );
}

main().catch((err) => {
  console.error("Gagal membuat dokumen hasil pengujian:", err);
  process.exit(1);
});
