import fs from "node:fs";
import path from "node:path";
import React from "react";
import {
  Document,
  Font,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

// Nonaktifkan pemenggalan kata otomatis agar kata bahasa Indonesia tetap utuh
Font.registerHyphenationCallback((word) => [word]);

const TOTAL_PAGES = 12;

const C = {
  navy: "#0F4C81",
  navyDark: "#0B355C",
  sky: "#0284C7",
  skySoft: "#F0F9FF",
  skyBorder: "#BAE6FD",
  green: "#15803D",
  greenBright: "#22A06B",
  greenSoft: "#ECFDF5",
  greenBorder: "#A7F3D0",
  amber: "#B45309",
  amberBright: "#F59E0B",
  amberSoft: "#FFFBEB",
  amberBorder: "#FDE68A",
  slate900: "#0F172A",
  slate700: "#334155",
  slate500: "#64748B",
  slate400: "#94A3B8",
  slate200: "#E2E8F0",
  slate100: "#F1F5F9",
  slate50: "#F8FAFC",
  white: "#FFFFFF",
};

const styles = StyleSheet.create({
  /* ===== COVER PAGE ===== */
  coverPage: {
    fontFamily: "Helvetica",
    backgroundColor: C.white,
    padding: 0,
    flexDirection: "column",
    justifyContent: "space-between",
  },
  coverTopBand: {
    backgroundColor: C.navy,
    paddingTop: 42,
    paddingBottom: 34,
    paddingHorizontal: 46,
  },
  coverInstBadge: {
    alignSelf: "flex-start",
    backgroundColor: "rgba(255,255,255,0.14)",
    borderWidth: 1,
    borderColor: "rgba(255,255,255,0.28)",
    borderRadius: 999,
    paddingVertical: 5,
    paddingHorizontal: 14,
    marginBottom: 18,
  },
  coverInstBadgeText: {
    color: "#E0F2FE",
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    letterSpacing: 1.2,
  },
  coverHeroTitle: {
    color: C.white,
    fontSize: 32,
    fontFamily: "Helvetica-Bold",
    lineHeight: 1.15,
    marginBottom: 8,
  },
  coverHeroSub: {
    color: "#BAE6FD",
    fontSize: 12.5,
    lineHeight: 1.5,
    maxWidth: 440,
  },
  triStrip: {
    flexDirection: "row",
    height: 6,
    width: "100%",
  },
  coverBody: {
    flex: 1,
    paddingHorizontal: 46,
    paddingTop: 34,
    paddingBottom: 24,
    justifyContent: "space-between",
  },
  coverLogoBox: {
    alignItems: "center",
    justifyContent: "center",
    paddingVertical: 26,
    paddingHorizontal: 28,
    backgroundColor: C.slate50,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 16,
  },
  coverLogoImg: {
    height: 74,
    objectFit: "contain",
    marginBottom: 12,
  },
  coverLogoCaption: {
    fontSize: 11,
    color: C.slate500,
    letterSpacing: 0.4,
  },
  coverHighlights: {
    flexDirection: "row",
    gap: 10,
    marginTop: 22,
  },
  coverHighlightCard: {
    flex: 1,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.slate200,
    borderTopWidth: 3,
    borderRadius: 10,
    padding: 12,
  },
  coverHighlightTitle: {
    fontSize: 10,
    fontFamily: "Helvetica-Bold",
    color: C.slate900,
    marginBottom: 4,
  },
  coverHighlightDesc: {
    fontSize: 8.5,
    color: C.slate500,
    lineHeight: 1.4,
  },
  coverAccessBox: {
    backgroundColor: C.skySoft,
    borderWidth: 1,
    borderColor: C.skyBorder,
    borderRadius: 12,
    padding: 16,
    marginTop: 22,
  },
  coverAccessLabel: {
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    color: C.sky,
    letterSpacing: 0.8,
    marginBottom: 4,
  },
  coverAccessUrl: {
    fontSize: 15,
    fontFamily: "Helvetica-Bold",
    color: C.navy,
    marginBottom: 6,
  },
  coverAccessMeta: {
    fontSize: 9,
    color: C.slate700,
    lineHeight: 1.45,
  },
  coverFooter: {
    backgroundColor: C.slate50,
    borderTopWidth: 1,
    borderTopColor: C.slate200,
    paddingVertical: 16,
    paddingHorizontal: 46,
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },
  coverFooterLeft: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: C.slate700,
  },
  coverFooterRight: {
    fontSize: 8.5,
    color: C.slate500,
  },

  /* ===== INTERIOR PAGE ===== */
  page: {
    fontFamily: "Helvetica",
    backgroundColor: C.white,
    paddingTop: 30,
    paddingBottom: 34,
    paddingHorizontal: 40,
    fontSize: 9.5,
    color: C.slate700,
    flexDirection: "column",
  },
  runningHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingBottom: 8,
    marginBottom: 14,
    borderBottomWidth: 1,
    borderBottomColor: C.slate200,
  },
  runningHeaderLeft: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
  },
  runningHeaderIcon: {
    width: 14,
    height: 14,
    objectFit: "contain",
  },
  runningHeaderTitle: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: C.navy,
    letterSpacing: 0.6,
  },
  runningHeaderTag: {
    fontSize: 7.5,
    fontFamily: "Helvetica-Bold",
    color: C.sky,
    backgroundColor: C.skySoft,
    paddingVertical: 2.5,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  contentArea: {
    flex: 1,
  },
  runningFooter: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingTop: 8,
    marginTop: 10,
    borderTopWidth: 1,
    borderTopColor: C.slate200,
  },
  runningFooterText: {
    fontSize: 7.8,
    color: C.slate400,
  },
  runningFooterPage: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: C.slate500,
  },

  /* ===== CHAPTER HEADER ===== */
  chapterWrap: {
    marginBottom: 12,
  },
  chapterTopRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 4,
  },
  chapterNumPill: {
    backgroundColor: C.navy,
    color: C.white,
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: 999,
  },
  chapterAudiencePill: {
    fontSize: 7.8,
    fontFamily: "Helvetica-Bold",
    paddingVertical: 3,
    paddingHorizontal: 8,
    borderRadius: 999,
  },
  chapterTitle: {
    fontSize: 16,
    fontFamily: "Helvetica-Bold",
    color: C.slate900,
    marginBottom: 3,
  },
  chapterSubtitle: {
    fontSize: 9.2,
    color: C.slate500,
    lineHeight: 1.4,
  },
  chapterRule: {
    flexDirection: "row",
    height: 2.5,
    width: 96,
    marginTop: 7,
  },

  /* ===== SECTION & TEXT ===== */
  sectionHeading: {
    fontSize: 11,
    fontFamily: "Helvetica-Bold",
    color: C.navy,
    marginTop: 10,
    marginBottom: 5,
  },
  paragraph: {
    fontSize: 9.2,
    color: C.slate700,
    lineHeight: 1.5,
    marginBottom: 6,
  },
  bold: {
    fontFamily: "Helvetica-Bold",
    color: C.slate900,
  },

  /* ===== STEP ITEMS ===== */
  stepList: {
    gap: 6,
    marginBottom: 8,
  },
  stepRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 9,
    backgroundColor: C.slate50,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 9,
    paddingVertical: 7.5,
    paddingHorizontal: 10,
  },
  stepBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: C.navy,
    alignItems: "center",
    justifyContent: "center",
    marginTop: 1,
  },
  stepBadgeText: {
    color: C.white,
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
  },
  stepBody: {
    flex: 1,
  },
  stepTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: C.slate900,
    marginBottom: 2,
  },
  stepDesc: {
    fontSize: 8.8,
    color: C.slate700,
    lineHeight: 1.45,
  },

  /* ===== CALLOUTS ===== */
  callout: {
    borderWidth: 1,
    borderLeftWidth: 4,
    borderRadius: 8,
    paddingVertical: 8,
    paddingHorizontal: 11,
    marginTop: 6,
    marginBottom: 8,
  },
  calloutTitle: {
    fontSize: 8.8,
    fontFamily: "Helvetica-Bold",
    marginBottom: 2.5,
  },
  calloutText: {
    fontSize: 8.5,
    color: C.slate700,
    lineHeight: 1.45,
  },

  /* ===== CARDS & GRIDS ===== */
  grid2: {
    flexDirection: "row",
    gap: 10,
    marginBottom: 8,
  },
  card: {
    flex: 1,
    backgroundColor: C.white,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 10,
    padding: 10,
  },
  cardTitle: {
    fontSize: 9.5,
    fontFamily: "Helvetica-Bold",
    color: C.slate900,
    marginBottom: 3,
  },
  cardText: {
    fontSize: 8.5,
    color: C.slate700,
    lineHeight: 1.45,
  },

  /* ===== TABLE ===== */
  table: {
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 8,
    overflow: "hidden",
    marginBottom: 8,
  },
  tableHeader: {
    flexDirection: "row",
    backgroundColor: C.navy,
    paddingVertical: 6.5,
    paddingHorizontal: 10,
  },
  tableHeaderCell: {
    color: C.white,
    fontSize: 8.5,
    fontFamily: "Helvetica-Bold",
  },
  tableRow: {
    flexDirection: "row",
    paddingVertical: 6.5,
    paddingHorizontal: 10,
    borderTopWidth: 1,
    borderTopColor: C.slate200,
  },
  tableRowAlt: {
    backgroundColor: C.slate50,
  },
  tableCell: {
    fontSize: 8.5,
    color: C.slate700,
    lineHeight: 1.4,
  },

  /* ===== MOCKUP DIAGRAMS ===== */
  mockBox: {
    backgroundColor: C.slate50,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 10,
    padding: 10,
    marginBottom: 8,
  },
  mockCaption: {
    fontSize: 8,
    fontFamily: "Helvetica-Bold",
    color: C.slate500,
    marginBottom: 6,
    letterSpacing: 0.4,
  },
  bulletRow: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 6,
    marginBottom: 3.5,
  },
  bulletDot: {
    width: 4.5,
    height: 4.5,
    borderRadius: 2.25,
    backgroundColor: C.sky,
    marginTop: 4,
  },
  bulletText: {
    flex: 1,
    fontSize: 8.7,
    color: C.slate700,
    lineHeight: 1.42,
  },

  /* ===== FAQ ===== */
  faqCard: {
    backgroundColor: C.slate50,
    borderWidth: 1,
    borderColor: C.slate200,
    borderRadius: 8,
    paddingVertical: 7,
    paddingHorizontal: 10,
    marginBottom: 6,
  },
  faqQ: {
    fontSize: 9,
    fontFamily: "Helvetica-Bold",
    color: C.navy,
    marginBottom: 2,
  },
  faqA: {
    fontSize: 8.4,
    color: C.slate700,
    lineHeight: 1.42,
  },
});

function loadAssetDataUri(relPath: string, mime: string): string {
  const fullPath = path.join(process.cwd(), relPath);
  const buf = fs.readFileSync(fullPath);
  return `data:${mime};base64,${buf.toString("base64")}`;
}

const HORIZONTAL_LOGO_URI = loadAssetDataUri(
  "public/sipandu-logo-horizontal.png",
  "image/png"
);
const ICON_URI = loadAssetDataUri("public/icons/icon-192.png", "image/png");

function GuidePage({
  pageNum,
  tag,
  children,
}: {
  pageNum: number;
  tag: string;
  children: React.ReactNode;
}) {
  return (
    <Page size="A4" style={styles.page}>
      <View style={styles.runningHeader}>
        <View style={styles.runningHeaderLeft}>
          <Image src={ICON_URI} style={styles.runningHeaderIcon} />
          <Text style={styles.runningHeaderTitle}>
            BUKU PANDUAN PENGGUNA SIPANDU
          </Text>
        </View>
        <Text style={styles.runningHeaderTag}>{tag}</Text>
      </View>

      <View style={styles.contentArea}>{children}</View>

      <View style={styles.runningFooter}>
        <Text style={styles.runningFooterText}>
          BPS Kabupaten Garut · https://lhp-bpsgarut.vercel.app/
        </Text>
        <Text style={styles.runningFooterPage}>
          Halaman {pageNum} dari {TOTAL_PAGES}
        </Text>
      </View>
    </Page>
  );
}

function ChapterHeader({
  num,
  audience,
  audienceTone = "sky",
  title,
  subtitle,
}: {
  num: string;
  audience: string;
  audienceTone?: "sky" | "green" | "amber";
  title: string;
  subtitle: string;
}) {
  const pillStyle =
    audienceTone === "green"
      ? { backgroundColor: C.greenSoft, color: C.green }
      : audienceTone === "amber"
        ? { backgroundColor: C.amberSoft, color: C.amber }
        : { backgroundColor: C.skySoft, color: C.sky };

  return (
    <View style={styles.chapterWrap}>
      <View style={styles.chapterTopRow}>
        <Text style={styles.chapterNumPill}>BAB {num}</Text>
        <Text style={[styles.chapterAudiencePill, pillStyle]}>{audience}</Text>
      </View>
      <Text style={styles.chapterTitle}>{title}</Text>
      <Text style={styles.chapterSubtitle}>{subtitle}</Text>
      <View style={styles.chapterRule}>
        <View style={{ flex: 2, backgroundColor: C.sky }} />
        <View style={{ flex: 1, backgroundColor: C.greenBright }} />
        <View style={{ flex: 1, backgroundColor: C.amberBright }} />
      </View>
    </View>
  );
}

function StepItem({
  num,
  title,
  desc,
}: {
  num: number;
  title: string;
  desc: string;
}) {
  return (
    <View style={styles.stepRow}>
      <View style={styles.stepBadge}>
        <Text style={styles.stepBadgeText}>{num}</Text>
      </View>
      <View style={styles.stepBody}>
        <Text style={styles.stepTitle}>{title}</Text>
        <Text style={styles.stepDesc}>{desc}</Text>
      </View>
    </View>
  );
}

function Callout({
  type,
  title,
  text,
}: {
  type: "tip" | "important" | "info";
  title: string;
  text: string;
}) {
  const palette =
    type === "tip"
      ? {
          bg: C.greenSoft,
          border: C.greenBorder,
          left: C.greenBright,
          titleColor: C.green,
        }
      : type === "important"
        ? {
            bg: C.amberSoft,
            border: C.amberBorder,
            left: C.amberBright,
            titleColor: C.amber,
          }
        : {
            bg: C.skySoft,
            border: C.skyBorder,
            left: C.sky,
            titleColor: C.navy,
          };

  return (
    <View
      style={[
        styles.callout,
        {
          backgroundColor: palette.bg,
          borderColor: palette.border,
          borderLeftColor: palette.left,
        },
      ]}
    >
      <Text style={[styles.calloutTitle, { color: palette.titleColor }]}>
        {title}
      </Text>
      <Text style={styles.calloutText}>{text}</Text>
    </View>
  );
}

function Bullet({ text }: { text: string }) {
  return (
    <View style={styles.bulletRow}>
      <View style={styles.bulletDot} />
      <Text style={styles.bulletText}>{text}</Text>
    </View>
  );
}

function UserGuidePdf() {
  const tocItems = [
    ["Pengantar", "Daftar Isi & Mengenal SIPANDU", "Hal. 2"],
    ["BAB 1", "Cara Membuka & Memasang SIPANDU di HP (Android & iPhone)", "Hal. 3"],
    ["BAB 2", "Login, Mengenal Menu & Mengatur Tanda Tangan Digital", "Hal. 4"],
    ["BAB 3", "Bank Foto Lapangan (Jepret Cepat di Lokasi Tugas)", "Hal. 5"],
    ["BAB 4 (Bag. 1)", "Membuat LHP Baru & Mengisi Formulir Kegiatan", "Hal. 6"],
    ["BAB 4 (Bag. 2)", "Lampirkan Foto, Finalisasi & Unduh Dokumen (PDF / Word)", "Hal. 7"],
    ["BAB 5", "Menggunakan Beranda & Kalender Pribadi", "Hal. 8"],
    ["BAB 6", "Panduan Khusus Ketua Tim & Pimpinan (Kalender Tim & Peta)", "Hal. 9"],
    ["BAB 7 (Bag. 1)", "Panduan Admin: Pegawai, Import Excel & Tim Kegiatan", "Hal. 10"],
    ["BAB 7 (Bag. 2)", "Panduan Admin: Form Builder, Penanda Kalender & Instansi", "Hal. 11"],
    ["BAB 8", "Tanya Jawab (FAQ) & Bantuan Cepat", "Hal. 12"],
  ];

  return (
    <Document
      title="Buku Panduan Pengguna SIPANDU — BPS Kabupaten Garut"
      author="Rifky Maulana Putra"
      subject="Panduan Penggunaan Aplikasi SIPANDU BPS Kabupaten Garut"
    >
      {/* ==================== HALAMAN 1: COVER ==================== */}
      <Page size="A4" style={styles.coverPage}>
        <View>
          <View style={styles.coverTopBand}>
            <View style={styles.coverInstBadge}>
              <Text style={styles.coverInstBadgeText}>
                BADAN PUSAT STATISTIK KABUPATEN GARUT · EDISI 2026
              </Text>
            </View>
            <Text style={styles.coverHeroTitle}>
              BUKU PANDUAN{"\n"}PENGGUNA SIPANDU
            </Text>
            <Text style={styles.coverHeroSub}>
              Sistem Informasi Perjalanan Dinas Terpadu — Panduan langkah demi
              langkah yang ringkas, jelas, dan mudah dipraktikkan oleh Pegawai,
              Ketua Tim, Pimpinan, dan Admin.
            </Text>
          </View>
          <View style={styles.triStrip}>
            <View style={{ flex: 2, backgroundColor: C.sky }} />
            <View style={{ flex: 1, backgroundColor: C.greenBright }} />
            <View style={{ flex: 1, backgroundColor: C.amberBright }} />
          </View>
        </View>

        <View style={styles.coverBody}>
          <View>
            <View style={styles.coverLogoBox}>
              <Image src={HORIZONTAL_LOGO_URI} style={styles.coverLogoImg} />
              <Text style={styles.coverLogoCaption}>
                Sistem Informasi Perjalanan Dinas Terpadu
              </Text>
            </View>

            <View style={styles.coverHighlights}>
              <View
                style={[styles.coverHighlightCard, { borderTopColor: C.sky }]}
              >
                <Text style={styles.coverHighlightTitle}>
                  LHP Otomatis (PDF & Word)
                </Text>
                <Text style={styles.coverHighlightDesc}>
                  Cukup isi formulir, narasi laporan, foto, dan tanda tangan
                  langsung tersusun rapi siap cetak.
                </Text>
              </View>
              <View
                style={[
                  styles.coverHighlightCard,
                  { borderTopColor: C.greenBright },
                ]}
              >
                <Text style={styles.coverHighlightTitle}>
                  Bisa Dipasang di HP
                </Text>
                <Text style={styles.coverHighlightDesc}>
                  Dapat dipasang di layar depan HP Android & iPhone layaknya
                  aplikasi resmi tanpa ribet.
                </Text>
              </View>
              <View
                style={[
                  styles.coverHighlightCard,
                  { borderTopColor: C.amberBright },
                ]}
              >
                <Text style={styles.coverHighlightTitle}>
                  Kalender & Monitoring
                </Text>
                <Text style={styles.coverHighlightDesc}>
                  Mencegah bentrok tanggal LHP sekaligus memudahkan pemantauan
                  kegiatan oleh Ketua Tim & Pimpinan.
                </Text>
              </View>
            </View>

            <View style={styles.coverAccessBox}>
              <Text style={styles.coverAccessLabel}>
                ALAMAT RESMI APLIKASI SIPANDU
              </Text>
              <Text style={styles.coverAccessUrl}>
                https://lhp-bpsgarut.vercel.app/
              </Text>
              <Text style={styles.coverAccessMeta}>
                Dapat diakses melalui HP Android (Chrome), iPhone (Safari),
                maupun Laptop/Komputer kantor.{"\n"}Gunakan username dan
                password yang diberikan oleh Admin BPS Kabupaten Garut.
              </Text>
            </View>
          </View>
        </View>

        <View style={styles.coverFooter}>
          <Text style={styles.coverFooterLeft}>
            BPS Kabupaten Garut · SIPANDU
          </Text>
          <Text style={styles.coverFooterRight}>
            Disusun & Dikembangkan oleh Rifky Maulana Putra · 2026
          </Text>
        </View>
      </Page>

      {/* ==================== HALAMAN 2: DAFTAR ISI & PENGENALAN ==================== */}
      <GuidePage pageNum={2} tag="PENGANTAR">
        <ChapterHeader
          num="0"
          audience="UNTUK SEMUA PENGGUNA"
          title="Daftar Isi & Mengenal SIPANDU"
          subtitle="Panduan ini disusun berurutan mulai dari pemasangan di HP, pembuatan LHP harian, hingga pengelolaan oleh Ketua Tim, Pimpinan, dan Admin."
        />

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: 92 }]}>Bagian</Text>
            <Text style={[styles.tableHeaderCell, { flex: 1 }]}>
              Pokok Bahasan
            </Text>
            <Text
              style={[
                styles.tableHeaderCell,
                { width: 52, textAlign: "right" },
              ]}
            >
              Halaman
            </Text>
          </View>
          {tocItems.map(([bagian, judul, hal], idx) => (
            <View
              key={idx}
              style={[styles.tableRow, idx % 2 === 1 ? styles.tableRowAlt : {}]}
            >
              <Text
                style={[
                  styles.tableCell,
                  { width: 92, fontFamily: "Helvetica-Bold", color: C.navy },
                ]}
              >
                {bagian}
              </Text>
              <Text style={[styles.tableCell, { flex: 1 }]}>{judul}</Text>
              <Text
                style={[
                  styles.tableCell,
                  {
                    width: 52,
                    textAlign: "right",
                    fontFamily: "Helvetica-Bold",
                    color: C.slate500,
                  },
                ]}
              >
                {hal}
              </Text>
            </View>
          ))}
        </View>

        <Text style={styles.sectionHeading}>
          Bab Mana yang Perlu Bapak/Ibu Baca?
        </Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: 120 }]}>
              Peran di Kantor
            </Text>
            <Text style={[styles.tableHeaderCell, { width: 115 }]}>
              Bab Wajib Dibaca
            </Text>
            <Text style={[styles.tableHeaderCell, { flex: 1 }]}>
              Tugas Utama di SIPANDU
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text
              style={[
                styles.tableCell,
                { width: 120, fontFamily: "Helvetica-Bold" },
              ]}
            >
              Pegawai / Petugas
            </Text>
            <Text style={[styles.tableCell, { width: 115, color: C.navy }]}>
              Bab 1 – Bab 5 & Bab 8
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Pasang aplikasi, atur tanda tangan, jepret foto lapangan, buat &
              unduh LHP (Word/PDF), cek kalender pribadi.
            </Text>
          </View>
          <View style={[styles.tableRow, styles.tableRowAlt]}>
            <Text
              style={[
                styles.tableCell,
                { width: 120, fontFamily: "Helvetica-Bold" },
              ]}
            >
              Ketua Tim & Pimpinan
            </Text>
            <Text style={[styles.tableCell, { width: 115, color: C.green }]}>
              Semua di atas + Bab 6
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Memantau jadwal LHP anggota di Kalender Tim serta meninjau sebaran
              dokumentasi lapangan di peta Monitoring.
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text
              style={[
                styles.tableCell,
                { width: 120, fontFamily: "Helvetica-Bold" },
              ]}
            >
              Admin Aplikasi
            </Text>
            <Text style={[styles.tableCell, { width: 115, color: C.amber }]}>
              Seluruh Bab (1 – 8)
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Kelola akun pegawai & import Excel, kelola tim/kegiatan, desain
              template form, penanda kalender, dan pengaturan Kepala BPS.
            </Text>
          </View>
        </View>

        <Callout
          type="tip"
          title="TENANG, SANGAT MUDAH DIGUNAKAN!"
          text="Bapak/Ibu tidak perlu khawatir salah menekan tombol. Pada setiap tombol penting (seperti Hapus, Finalisasi, atau Keluar), SIPANDU selalu memunculkan kotak konfirmasi 'Apakah Anda yakin?' terlebih dahulu."
        />
      </GuidePage>

      {/* ==================== HALAMAN 3: BAB 1 INSTALL ANDROID & IPHONE ==================== */}
      <GuidePage pageNum={3} tag="BAB 1 · INSTALASI DI HP">
        <ChapterHeader
          num="1"
          audience="UNTUK SEMUA PEGAWAI"
          title="Cara Membuka & Memasang SIPANDU di HP"
          subtitle="SIPANDU dapat dipasang langsung di layar depan HP Android maupun iPhone sehingga terasa seperti aplikasi biasa — tanpa perlu repot membuka browser setiap kali bertugas."
        />

        <Text style={styles.sectionHeading}>
          A. Cara Memasang di HP Android (Google Chrome)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buka Google Chrome di HP Android Anda"
            desc="Ketik alamat https://lhp-bpsgarut.vercel.app/ pada kolom alamat di bagian atas Chrome (atau langsung klik tautan yang dibagikan di grup WhatsApp kantor)."
          />
          <StepItem
            num={2}
            title="Masuk (Login) Menggunakan Akun Anda"
            desc="Masukkan Username dan Password yang sudah diberikan oleh Admin, lalu tekan tombol Masuk."
          />
          <StepItem
            num={3}
            title="Tekan Tombol Biru 'Pasang' di Pojok Kanan Atas"
            desc="Setelah masuk ke halaman Beranda, perhatikan bilah gelap di bagian paling atas layar HP. Ketuk tombol biru bertuliskan 'Pasang', lalu tekan 'Install' pada kotak konfirmasi yang muncul."
          />
          <StepItem
            num={4}
            title="Selesai! Ikon SIPANDU Sudah Ada di Layar HP"
            desc="Tunggu 2–3 detik. Ikon Pin-S SIPANDU akan otomatis muncul di layar utama & daftar aplikasi HP Anda. Lain kali cukup ketuk ikon tersebut — tampil layar penuh tanpa bilah alamat Chrome!"
          />
        </View>

        {/* Visual Mockup Bilah Atas HP */}
        <View style={styles.mockBox}>
          <Text style={styles.mockCaption}>
            ILUSTRASI LETAK TOMBOL PASANG DI LAYAR HP ANDROID
          </Text>
          <View
            style={{
              backgroundColor: C.slate900,
              borderRadius: 10,
              paddingVertical: 10,
              paddingHorizontal: 12,
              flexDirection: "row",
              justifyContent: "space-between",
              alignItems: "center",
            }}
          >
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <View
                style={{
                  width: 24,
                  height: 24,
                  borderRadius: 6,
                  backgroundColor: C.white,
                  padding: 3,
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <Image
                  src={ICON_URI}
                  style={{ width: 18, height: 18, objectFit: "contain" }}
                />
              </View>
              <View>
                <Text
                  style={{
                    color: C.white,
                    fontSize: 9.5,
                    fontFamily: "Helvetica-Bold",
                  }}
                >
                  SIPANDU
                </Text>
                <Text style={{ color: "#94A3B8", fontSize: 7.5 }}>
                  Nama Pegawai
                </Text>
              </View>
            </View>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
              <View
                style={{
                  backgroundColor: C.sky,
                  borderRadius: 6,
                  paddingVertical: 4,
                  paddingHorizontal: 9,
                  borderWidth: 1.5,
                  borderColor: "#7DD3FC",
                }}
              >
                <Text
                  style={{
                    color: C.white,
                    fontSize: 8.5,
                    fontFamily: "Helvetica-Bold",
                  }}
                >
                  Pasang  &lt;-- Ketuk di sini!
                </Text>
              </View>
              <Text style={{ color: "#CBD5E1", fontSize: 8 }}>Profil</Text>
              <Text style={{ color: "#CBD5E1", fontSize: 8 }}>Keluar</Text>
            </View>
          </View>
          <Text style={{ fontSize: 7.8, color: C.slate500, marginTop: 6 }}>
            *Alternatif jika tombol biru belum terlihat: ketuk titik tiga di
            pojok kanan atas Chrome, lalu pilih menu "Install aplikasi" atau
            "Tambahkan ke layar utama".
          </Text>
        </View>

        <Text style={styles.sectionHeading}>
          B. Cara Memasang di iPhone / iPad (Browser Safari)
        </Text>
        <View style={styles.grid2}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Langkah 1 & 2 di Safari</Text>
            <Text style={styles.cardText}>
              1. Buka https://lhp-bpsgarut.vercel.app/ lewat Safari lalu login.
              {"\n"}2. Ketuk tombol Bagikan (ikon kotak dengan panah ke atas) di
              bagian bawah layar Safari.
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Langkah 3 (Selesai)</Text>
            <Text style={styles.cardText}>
              3. Gulir sedikit ke bawah lalu pilih "Tambahkan ke Layar Utama"
              (Add to Home Screen), kemudian ketuk "Tambah" di pojok kanan atas.
            </Text>
          </View>
        </View>

        <Callout
          type="tip"
          title="TIPS PINTASAN CEPAT & PEMBARUAN OTOMATIS"
          text="1) Tekan agak lama pada ikon SIPANDU di layar HP Android untuk memunculkan pintasan langsung ke 'Jepret Foto' atau 'Buat LHP'.  2) Setelah terpasang, tombol 'Pasang' otomatis hilang sendiri. Jika ada pembaruan fitur atau data baru dari kantor, Bapak/Ibu TIDAK perlu menghapus atau menginstall ulang aplikasi."
        />
      </GuidePage>

      {/* ==================== HALAMAN 4: BAB 2 LOGIN, MENU & TTD ==================== */}
      <GuidePage pageNum={4} tag="BAB 2 · LOGIN & PROFIL">
        <ChapterHeader
          num="2"
          audience="WAJIB DILAKUKAN DI AWAL"
          audienceTone="green"
          title="Login, Mengenal Menu & Tanda Tangan Digital"
          subtitle="Langkah pertama setelah membuka aplikasi: masuk ke akun, mengenal menu utama, dan menyiapkan tanda tangan digital agar otomatis tercetak di setiap LHP."
        />

        <Text style={styles.sectionHeading}>A. Masuk ke Akun (Login)</Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Ketik Username & Password"
            desc="Masukkan username (huruf kecil tanpa spasi, contoh: budi.santoso) dan password dari Admin. Lalu ketuk tombol biru Masuk."
          />
          <StepItem
            num={2}
            title="Jika Lupa Password"
            desc="Jangan panik. Hubungi Admin BPS Kabupaten Garut untuk melakukan reset password akun Anda, lalu masuk kembali."
          />
        </View>

        <Text style={styles.sectionHeading}>B. Mengenal Menu Navigasi</Text>
        <View style={styles.mockBox}>
          <Text style={styles.mockCaption}>
            TAMPILAN MENU BAWAH DI HP (DI LAPTOP TERLETAK DI SISI KIRI LAYAR)
          </Text>
          <View
            style={{
              backgroundColor: C.white,
              borderWidth: 1,
              borderColor: C.slate200,
              borderRadius: 10,
              paddingVertical: 8,
              paddingHorizontal: 6,
              flexDirection: "row",
              justifyContent: "space-around",
            }}
          >
            {[
              ["Beranda", "Daftar LHP Anda", true],
              ["Bank Foto", "Simpan foto cepat", false],
              ["Buat LHP", "Tulis laporan baru", false],
              ["Kalender", "Jadwal & bentrok", false],
              ["Monitoring", "Khusus Ketua/Pimp.", false],
            ].map(([lbl, sub, active], i) => (
              <View key={i} style={{ alignItems: "center", width: 88 }}>
                <View
                  style={{
                    backgroundColor: active ? "#E0F2FE" : C.slate100,
                    paddingVertical: 3,
                    paddingHorizontal: 10,
                    borderRadius: 999,
                    marginBottom: 3,
                  }}
                >
                  <Text
                    style={{
                      fontSize: 8.5,
                      fontFamily: "Helvetica-Bold",
                      color: active ? C.navy : C.slate700,
                    }}
                  >
                    {lbl as string}
                  </Text>
                </View>
                <Text
                  style={{ fontSize: 7, color: C.slate500, textAlign: "center" }}
                >
                  {sub as string}
                </Text>
              </View>
            ))}
          </View>
          <Text style={{ fontSize: 7.8, color: C.slate500, marginTop: 5 }}>
            Menu Profil & Tanda Tangan di HP terletak di ikon orang pada bilah
            atas kanan layar. Di Laptop ada di menu sisi kiri.
          </Text>
        </View>

        <Text style={styles.sectionHeading}>
          C. Mengatur Profil & Tanda Tangan Digital (Cukup 1 Kali!)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buka Halaman Profil & Tanda Tangan"
            desc="Di HP: ketuk ikon Profil (gambar orang) di pojok kanan atas. Di Laptop: klik menu Profil & TTD di sidebar kiri."
          />
          <StepItem
            num={2}
            title="Buat Tanda Tangan Digital (Pilih Salah Satu Cara)"
            desc="Cara 1 (Coret Langsung): Coretkan tanda tangan Anda dengan jari/mouse di kotak putih yang tersedia, lalu tekan Simpan Tanda Tangan.  Cara 2 (Unggah Foto): Tanda tangan di kertas putih polos, foto yang jelas, lalu tekan Upload Gambar TTD."
          />
          <StepItem
            num={3}
            title="Periksa Nama, Gelar, NIP & Ganti Password"
            desc="Pastikan Nama Lengkap (beserta gelar) dan NIP sudah benar karena akan otomatis tercetak di bagian bawah setiap dokumen LHP. Anda juga sangat disarankan mengganti password bawaan (minimal 5 karakter) lalu tekan Simpan Perubahan."
          />
        </View>

        <Callout
          type="important"
          title="PENTING: TANDA TANGAN OTOMATIS MASUK KE LHP"
          text="Setelah tanda tangan tersimpan di halaman Profil, Bapak/Ibu tidak perlu lagi menempel tanda tangan secara manual di Word atau PDF. Setiap kali mengunduh LHP, tanda tangan akan langsung terpasang rapi!"
        />
      </GuidePage>

      {/* ==================== HALAMAN 5: BAB 3 BANK FOTO LAPANGAN ==================== */}
      <GuidePage pageNum={5} tag="BAB 3 · BANK FOTO LAPANGAN">
        <ChapterHeader
          num="3"
          audience="UNTUK SEMUA PEGAWAI"
          title="Bank Foto Lapangan (Jepret Cepat di Lokasi)"
          subtitle="Saat sedang bertugas di desa atau lapangan, Bapak/Ibu tidak perlu repot langsung mengetik LHP panjang di bawah terik matahari. Cukup foto dulu 5 detik, isi LHP-nya nanti saat santai!"
        />

        <View style={styles.grid2}>
          <View
            style={[
              styles.card,
              { backgroundColor: C.skySoft, borderColor: C.skyBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: C.navy }]}>
              Saat di Lokasi Tugas (5 Detik)
            </Text>
            <Text style={styles.cardText}>
              Buka SIPANDU &gt; ketuk tombol Kamera Cepat &gt; ambil foto kegiatan &gt;
              selesai! Foto langsung tersimpan aman di Bank Foto Anda.
            </Text>
          </View>
          <View
            style={[
              styles.card,
              { backgroundColor: C.greenSoft, borderColor: C.greenBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: C.green }]}>
              Saat di Kantor / Rumah (Santai)
            </Text>
            <Text style={styles.cardText}>
              Buka menu Bank Foto &gt; centang foto yang tadi diambil &gt; tekan Buat
              LHP dari Foto Terpilih &gt; lengkapi formulir &amp; cetak!
            </Text>
          </View>
        </View>

        <Text style={styles.sectionHeading}>
          Langkah Mengambil Foto ke Bank Foto
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Ketuk Tombol 'Jepret Foto Cepat' di Beranda (atau Menu Bank Foto)"
            desc="Di bagian atas Beranda ada kotak pintas Kamera Lapangan, atau Anda juga bisa masuk ke menu Bank Foto di bilah bawah lalu tekan tombol Ambil Foto Lapangan."
          />
          <StepItem
            num={2}
            title="Pilih 'Izinkan (Allow)' Jika HP Menanyakan Izin"
            desc="Saat pertama kali memakai kamera di SIPANDU, HP akan memunculkan kotak izin akses Kamera dan Lokasi. Pastikan memilih Izinkan (Allow) agar kamera langsung terbuka dengan normal."
          />
          <StepItem
            num={3}
            title="Arahkan Kamera dan Tekan Tombol Jepret"
            desc="Ambil foto dokumentasi kegiatan lapangan. Setelah foto tampil di pratinjau, tekan Simpan ke Bank Foto. Akan muncul notifikasi hijau di pojok kanan atas tanda foto berhasil tersimpan."
          />
          <StepItem
            num={4}
            title="Lampirkan Foto ke LHP Kapan Saja"
            desc="Buka menu Bank Foto. Centang satu atau beberapa foto yang ingin dipakai (maksimal 4 foto agar cetakan LHP pas dan rapi), lalu ketuk tombol biru Buat LHP dari Foto Terpilih. Tanggal tugas akan otomatis menyesuaikan tanggal foto!"
          />
        </View>

        <Text style={styles.sectionHeading}>
          Mengelola Daftar Foto di Bank Foto
        </Text>
        <Bullet text="Gunakan tab filter Semua / Belum Dipakai / Sudah Dipakai LHP agar mudah melihat foto mana saja yang belum dibuatkan LHP-nya." />
        <Bullet text="Ukuran foto otomatis dikompresi oleh sistem menjadi ringan sehingga tidak menghabiskan kuota internet maupun memori HP Anda." />
        <Bullet text="Jika Anda menghapus foto dari Bank Foto padahal foto itu sudah sempat masuk ke suatu LHP, jangan khawatir — foto di dalam LHP tersebut tetap aman dan tidak ikut hilang." />

        <Callout
          type="tip"
          title="TIPS AGAR FOTO DOKUMENTASI RAPI SAAT DICETAK"
          text="Disarankan memotret dalam posisi HP mendatar (landscape) dan melampirkan 1 sampai 2 foto yang paling jelas untuk setiap LHP agar tampilan PDF maupun Word terlihat proporsional."
        />
      </GuidePage>

      {/* ==================== HALAMAN 6: BAB 4 BAG 1 MEMBUAT LHP ==================== */}
      <GuidePage pageNum={6} tag="BAB 4 · MEMBUAT LHP (1/2)">
        <ChapterHeader
          num="4"
          audience="UNTUK SEMUA PEGAWAI"
          title="Membuat LHP Baru & Mengisi Formulir"
          subtitle="Panduan menyusun Laporan Hasil Perjalanan Dinas, baik untuk LHP Standar, Form Resmi SPKRT 2027, maupun Form Kustom dari kegiatan lainnya."
        />

        {/* Visual Alur 4 Langkah */}
        <View style={styles.mockBox}>
          <Text style={styles.mockCaption}>ALUR SINGKAT PEMBUATAN LHP</Text>
          <View style={{ flexDirection: "row", gap: 6, alignItems: "center" }}>
            {[
              ["1. Pilih Tim", "Kegiatan & tanggal"],
              ["2. Isi Form", "Narasi terisi otomatis"],
              ["3. Lampir Foto", "Bank Foto / Kamera"],
              ["4. Finalisasi", "Unduh PDF & Word"],
            ].map(([t, s], i) => (
              <View
                key={i}
                style={{
                  flex: 1,
                  backgroundColor: C.white,
                  borderWidth: 1,
                  borderColor: i === 3 ? C.greenBorder : C.skyBorder,
                  borderRadius: 8,
                  paddingVertical: 6,
                  paddingHorizontal: 7,
                  alignItems: "center",
                }}
              >
                <Text
                  style={{
                    fontSize: 8.3,
                    fontFamily: "Helvetica-Bold",
                    color: i === 3 ? C.green : C.navy,
                  }}
                >
                  {t}
                </Text>
                <Text
                  style={{
                    fontSize: 7.2,
                    color: C.slate500,
                    marginTop: 1.5,
                    textAlign: "center",
                  }}
                >
                  {s}
                </Text>
              </View>
            ))}
          </View>
        </View>

        <Text style={styles.sectionHeading}>
          Langkah 1 — Pilih Tim / Kegiatan & Tanggal Tugas
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Ketuk Menu 'Buat LHP'"
            desc="Pilih Tim / Kegiatan yang sedang Anda jalankan dari daftar dropdown. Formulir isian akan otomatis menyesuaikan jenis kegiatan yang dipilih."
          />
          <StepItem
            num={2}
            title="Tentukan Tanggal Perjalanan Dinas"
            desc="Aturan sistem: 1 pegawai hanya dapat membuat 1 LHP pada tanggal yang sama. Jika pada tanggal tersebut Anda sudah punya LHP, sistem akan memberi peringatan agar tidak terjadi double klaim."
          />
        </View>

        <Callout
          type="important"
          title="JIKA MUNCUL KOTAK PERINGATAN KUNING DARI ADMIN"
          text="Kotak kuning berarti Admin menandai ada agenda kantor pada tanggal tersebut (misalnya Rapat Kantor atau Prioritas Kegiatan tertentu). Pesan ini bersifat PENGINGAT — Bapak/Ibu tetap dapat melanjutkan membuat LHP jika memang memiliki surat tugas."
        />

        <Text style={styles.sectionHeading}>
          Langkah 2 — Mengisi Formulir Sesuai Jenis Kegiatan
        </Text>
        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: 118 }]}>
              Jenis Formulir
            </Text>
            <Text style={[styles.tableHeaderCell, { flex: 1 }]}>
              Cara Pengisian
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text
              style={[
                styles.tableCell,
                { width: 118, fontFamily: "Helvetica-Bold", color: C.navy },
              ]}
            >
              A. LHP Standar
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Ketik Tujuan (misal: Desa Sukaratu, Kec. Banyuresmi), cek Perihal
              (sudah terisi otomatis sesuai tim dan boleh disesuaikan), lalu
              ketik uraian hasil kegiatan di kotak Laporan Kegiatan.
            </Text>
          </View>
          <View style={[styles.tableRow, styles.tableRowAlt]}>
            <Text
              style={[
                styles.tableCell,
                { width: 118, fontFamily: "Helvetica-Bold", color: C.green },
              ]}
            >
              B. Form Resmi SPKRT 2027
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Pilih Wilayah Garut secara berurutan (Kecamatan &gt; Desa &gt; SLS),
              lalu isi pertanyaan pengawasan yang tersedia. Kolom bertuliskan
              "Boleh dikosongkan" tidak wajib diisi. Jika P.16 memilih opsi 3,
              pertanyaan P.17 & P.18 otomatis dilewati. Narasi LHP berformat
              poin strip (-) langsung tersusun otomatis!
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text
              style={[
                styles.tableCell,
                { width: 118, fontFamily: "Helvetica-Bold", color: C.sky },
              ]}
            >
              C. Form Kustom Kegiatan Lain
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Ikuti pertanyaan yang dirancang Admin untuk kegiatan tersebut.
              Hasil narasi LHP di bagian bawah juga otomatis terisi mengikuti
              jawaban Anda dan tetap dapat disunting bila perlu.
            </Text>
          </View>
        </View>
      </GuidePage>

      {/* ==================== HALAMAN 7: BAB 4 BAG 2 FOTO, FINALISASI & UNDUH ==================== */}
      <GuidePage pageNum={7} tag="BAB 4 · FINALISASI & UNDUH (2/2)">
        <ChapterHeader
          num="4"
          audience="LANJUTAN · SEMUA PEGAWAI"
          title="Foto Dokumentasi, Finalisasi & Unduh LHP"
          subtitle="Cara melampirkan foto bukti lapangan, menyelesaikan LHP, hingga mengunduh file Word (.docx) dan PDF yang rapi siap cetak."
        />

        <Text style={styles.sectionHeading}>
          Langkah 3 — Melampirkan Foto Dokumentasi
        </Text>
        <Text style={styles.paragraph}>
          Pada bagian Foto Dokumentasi di editor LHP, tersedia 3 tombol praktis
          yang bisa Anda pilih:
        </Text>
        <Bullet text="Pilih dari Bank Foto (Paling Disarankan): Pilih foto yang sebelumnya sudah Anda jepret saat di lokasi tugas." />
        <Bullet text="Kamera Langsung: Ambil foto langsung saat itu juga jika sedang berada di lokasi." />
        <Bullet text="Pilih dari Galeri: Ambil foto yang tersimpan di galeri HP atau komputer Anda." />

        <Text style={styles.sectionHeading}>
          Langkah 4 — Simpan Draft vs Finalisasi LHP
        </Text>
        <View style={styles.grid2}>
          <View style={styles.card}>
            <Text style={[styles.cardTitle, { color: C.amber }]}>
              Simpan sebagai Draft
            </Text>
            <Text style={styles.cardText}>
              Gunakan tombol ini jika laporan belum lengkap (misalnya menunggu
              foto tambahan atau masih ingin memeriksa nama petugas). Anda bisa
              melanjutkannya kapan saja lewat Beranda.
            </Text>
          </View>
          <View
            style={[
              styles.card,
              { backgroundColor: C.greenSoft, borderColor: C.greenBorder },
            ]}
          >
            <Text style={[styles.cardTitle, { color: C.green }]}>
              Simpan & Finalisasi LHP
            </Text>
            <Text style={styles.cardText}>
              Gunakan tombol biru ini jika isi & foto sudah lengkap. Tekan "Ya,
              Finalisasi" pada kotak konfirmasi. Notifikasi hijau di pojok kanan
              atas akan muncul tanda LHP berhasil disimpan!
            </Text>
          </View>
        </View>

        <Text style={styles.sectionHeading}>
          Langkah 5 — Mengunduh Dokumen Word (.docx) & PDF
        </Text>
        <Text style={styles.paragraph}>
          Setelah LHP tersimpan (baik dari halaman detail LHP maupun langsung
          dari kartu di Beranda), tekan tombol unduh sesuai kebutuhan Anda:
        </Text>

        <View style={styles.table}>
          <View style={styles.tableHeader}>
            <Text style={[styles.tableHeaderCell, { width: 148 }]}>
              Pilihan Tombol Unduh
            </Text>
            <Text style={[styles.tableHeaderCell, { flex: 1 }]}>
              Isi File & Kapan Digunakan
            </Text>
          </View>
          <View style={styles.tableRow}>
            <Text
              style={[
                styles.tableCell,
                { width: 148, fontFamily: "Helvetica-Bold", color: C.navy },
              ]}
            >
              Unduh LHP Saja (PDF / Word)
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Berisi lembar Laporan Hasil Perjalanan Dinas (1 halaman A4 rapi
              dengan foto dokumentasi & tanda tangan digital). Cocok untuk
              lampiran SPJ / berkas perjalanan dinas.
            </Text>
          </View>
          <View style={[styles.tableRow, styles.tableRowAlt]}>
            <Text
              style={[
                styles.tableCell,
                { width: 148, fontFamily: "Helvetica-Bold", color: C.green },
              ]}
            >
              Unduh Form + LHP Lengkap (PDF / Word)
            </Text>
            <Text style={[styles.tableCell, { flex: 1 }]}>
              Tersedia khusus untuk kegiatan SPKRT 2027 dan Form Builder. Berisi
              lembar kuesioner pengawasan lengkap dengan kop logo BPS & SPKRT +
              lembar LHP di halaman terakhir (total 3 halaman A4 rapi).
            </Text>
          </View>
        </View>

        <Callout
          type="info"
          title="BEDANYA FORMAT PDF DAN WORD (.DOCX)"
          text="• Pilih PDF jika dokumen sudah final dan siap langsung dicetak (print) atau dikirim ke grup/SPJ — tata letaknya terkunci rapi di semua perangkat.  • Pilih Word (.docx) jika Bapak/Ibu masih perlu sedikit merapikan kalimat secara manual di Microsoft Word."
        />
      </GuidePage>

      {/* ==================== HALAMAN 8: BAB 5 BERANDA & KALENDER PRIBADI ==================== */}
      <GuidePage pageNum={8} tag="BAB 5 · BERANDA & KALENDER">
        <ChapterHeader
          num="5"
          audience="UNTUK SEMUA PEGAWAI"
          title="Menggunakan Beranda & Kalender Pribadi"
          subtitle="Cara mencari LHP lama dengan cepat, mengedit atau mencetak ulang laporan, serta memantau jadwal dinas Anda lewat Kalender Saya."
        />

        <Text style={styles.sectionHeading}>
          A. Memanfaatkan Halaman Beranda
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Ringkasan Angka di Bagian Atas"
            desc="Di bawah sapaan Selamat Pagi/Siang/Sore, Anda dapat melihat jumlah total LHP yang sudah dibuat, berapa yang berstatus Final, dan berapa yang masih Draft."
          />
          <StepItem
            num={2}
            title="Mencari & Menyaring LHP Lama"
            desc="Jika LHP Anda sudah banyak (puluhan laporan), gunakan kotak Pencarian (ketik nama desa/tujuan atau perihal), filter Kegiatan/Tim, filter Bulan, atau filter Status (Draft/Final). Daftar dibagi rapi per 10 laporan dengan tombol Sebelumnya / Berikutnya."
          />
          <StepItem
            num={3}
            title="Aksi Cepat pada Setiap Kartu LHP"
            desc="Pada tiap baris LHP Anda bisa langsung menekan tombol Edit (jika ingin memperbaiki), tombol Unduh Word/PDF (untuk mencetak ulang kapan saja), atau ikon Hapus (dilengkapi konfirmasi agar tidak terhapus tak sengaja)."
          />
        </View>

        <Text style={styles.sectionHeading}>
          B. Memantau Jadwal di Kalender Saya
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buka Menu Kalender & Ganti Bulan"
            desc="Ketuk menu Kalender. Tombol panah kiri (<) dan kanan (>) untuk mengganti bulan beserta tombol 'Hari Ini' berada tepat di atas kotak kalender agar mudah ditemukan."
          />
          <StepItem
            num={2}
            title="Membaca Penanda di Tanggal Kalender"
            desc="Tanggal yang sudah memiliki LHP Anda ditandai dengan label/warna kegiatan. Tanggal dengan latar kuning/amber menandakan adanya catatan agenda atau pengingat khusus dari Admin."
          />
          <StepItem
            num={3}
            title="Klik Tanggal Kosong untuk Langsung Membuat LHP"
            desc="Ketuk salah satu tanggal yang masih kosong, lalu klik tombol Buat LHP di Tanggal Ini — tanggal tugas otomatis terisi tanpa perlu memilih ulang."
          />
        </View>

        <Callout
          type="tip"
          title="LHP YANG SUDAH FINAL TETAP BISA DIPERBAIKI"
          text="Menemukan salah ketik nama desa atau ingin menambah foto setelah LHP berstatus Final? Tidak perlu menghapus LHP! Cukup buka kembali LHP tersebut dari Beranda, perbaiki isinya, lalu tekan Simpan & Perbarui."
        />
      </GuidePage>

      {/* ==================== HALAMAN 9: BAB 6 KETUA TIM & PIMPINAN ==================== */}
      <GuidePage pageNum={9} tag="BAB 6 · KETUA TIM & PIMPINAN">
        <ChapterHeader
          num="6"
          audience="KHUSUS KETUA TIM & PIMPINAN"
          audienceTone="green"
          title="Panduan Ketua Tim & Pimpinan"
          subtitle="Fitur pemantauan terpadu untuk melihat siapa saja yang turun ke lapangan setiap hari beserta verifikasi sebaran lokasi dokumentasinya."
        />

        <Callout
          type="info"
          title="PEMBAGIAN HAK AKSES PEMANTAUAN"
          text="• Ketua Tim: Otomatis hanya dapat melihat data LHP, Kalender Tim, dan Peta Monitoring untuk kegiatan/tim yang diketuainya saja.  • Pimpinan (Kepala BPS) & Admin: Dapat melihat seluruh tim dan kegiatan secara menyeluruh."
        />

        <Text style={styles.sectionHeading}>
          A. Kalender Tim (Melihat Siapa Membuat LHP di Tiap Tanggal)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buka Menu Kalender lalu Pilih Tab 'Kalender Tim'"
            desc="Di bagian atas halaman Kalender terdapat tombol pilihan 'Kalender Saya' dan 'Kalender Tim'. Ketuk 'Kalender Tim'."
          />
          <StepItem
            num={2}
            title="Pilih Kegiatan Tertentu atau Semua Kegiatan"
            desc="Gunakan menu dropdown Kegiatan untuk memfokuskan tampilan pada satu survei/tim saja, atau pilih 'Semua Kegiatan' untuk gambaran lengkap."
          />
          <StepItem
            num={3}
            title="Ketuk Tanggal untuk Melihat Daftar Pegawai"
            desc="Setiap tanggal menampilkan jumlah & nama pegawai yang menyusun LHP pada hari itu. Ketuk salah satu tanggal (atau nama pegawai) untuk membuka rincian LHP, foto dokumentasi, dan mengunduh PDF/Word-nya."
          />
        </View>

        <Text style={styles.sectionHeading}>
          B. Monitoring Peta Lapangan (Menu Monitoring)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buka Menu Monitoring & Atur Filter"
            desc="Pilih filter Tim/Kegiatan, Bulan, dan Status Verifikasi GPS sesuai kebutuhan evaluasi."
          />
          <StepItem
            num={2}
            title="Membaca Peta Sebaran Kabupaten Garut"
            desc="Setiap titik (pin) berwarna pada peta menunjukkan lokasi pengambilan foto lapangan pegawai. Ketuk pin pada peta untuk melihat pratinjau foto, nama pegawai, tujuan tugas, tautan Detail LHP, serta tombol buka langsung di Google Maps."
          />
          <StepItem
            num={3}
            title="Memahami Arti Status Verifikasi GPS"
            desc="• Hijau (GPS Terverifikasi): Foto memiliki titik koordinat valid dan tanggal foto sesuai tanggal tugas.  • Kuning (Tanggal Foto Berbeda): Koordinat ada, namun tanggal foto berbeda dengan tanggal LHP.  • Abu-abu (Tanpa GPS): Foto tidak membawa data lokasi (misalnya kiriman galeri yang metadata lokasinya terhapus)."
          />
        </View>
      </GuidePage>

      {/* ==================== HALAMAN 10: BAB 7 BAG 1 ADMIN ==================== */}
      <GuidePage pageNum={10} tag="BAB 7 · PANDUAN ADMIN (1/2)">
        <ChapterHeader
          num="7"
          audience="KHUSUS ADMIN APLIKASI"
          audienceTone="amber"
          title="Panduan Admin: Pegawai, Import Excel & Tim"
          subtitle="Mengelola seluruh akun pegawai secara satuan maupun massal lewat Excel, serta mengatur tim kegiatan beserta keanggotaannya."
        />

        <Text style={styles.sectionHeading}>
          A. Kelola Akun Pegawai (Tab Pegawai)
        </Text>
        <Bullet text="Tambah Satuan: Isi Username (minimal 5 karakter, tanpa spasi), Password awal (minimal 5 karakter), Nama Lengkap, NIP, Jabatan, Peran (Pegawai / Pimpinan / Admin), serta centang tim yang diikuti." />
        <Bullet text="Reset Password: Klik ikon Kunci di samping nama pegawai, ketik password baru minimal 5 karakter — sesi lama pegawai otomatis dicabut demi keamanan." />
        <Bullet text="Nonaktifkan / Hapus Akun: Gunakan tombol pada daftar pegawai untuk menonaktifkan sementara atau menghapus akun (dilengkapi dialog konfirmasi)." />

        <Text style={styles.sectionHeading}>
          B. Import Massal Pegawai Khusus Excel (.xlsx)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Klik Tombol 'Download Template Excel'"
            desc="File template-import-pegawai-sipandu.xlsx akan terunduh dengan 2 lembar (sheet): 'Data Pegawai' untuk diisi data, dan 'Petunjuk Pengisian' yang otomatis memuat daftar kode tim aktif saat ini."
          />
          <StepItem
            num={2}
            title="Isi Data di Sheet 'Data Pegawai'"
            desc="Kolom NIP sudah diformat sebagai Teks sehingga 18 digit NIP tidak berubah menjadi angka aneh. Pada kolom 'tim', pisahkan beberapa kode dengan titik koma (;) dan tambahkan :LEADER untuk Ketua Tim (contoh: SPKRT:LEADER;SE2026)."
          />
          <StepItem
            num={3}
            title="Klik 'Upload Excel (.xlsx)'"
            desc="Pilih file Excel yang sudah diisi (maksimal 5 MB & 500 baris per impor). Sistem otomatis melewati username yang sudah ada dan menampilkan ringkasan hasil impor beserta notifikasi Toast."
          />
        </View>

        <Text style={styles.sectionHeading}>
          C. Kelola Tim / Kegiatan & Anggota (Tab Tim & Kegiatan)
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buat Tim / Kegiatan Baru"
            desc="Isi Kode Tim (contoh: SPKRT), Nama Kegiatan, template Perihal bawaan, pilih Warna penanda kalender, lalu pilih Format Form (LHP Standar, Form Resmi SPKRT 2027, atau salah satu Template Form Builder)."
          />
          <StepItem
            num={2}
            title="Atur 40+ Anggota Tim dengan Cepat"
            desc="Klik tombol Atur Anggota pada tim. Gunakan kotak pencarian nama, tombol Pilih Semua untuk menandai banyak pegawai sekaligus, lalu klik ikon Mahkota pada pegawai yang ditunjuk sebagai Ketua Tim, dan tekan Simpan Anggota."
          />
        </View>
      </GuidePage>

      {/* ==================== HALAMAN 11: BAB 7 BAG 2 ADMIN FORM BUILDER ==================== */}
      <GuidePage pageNum={11} tag="BAB 7 · PANDUAN ADMIN (2/2)">
        <ChapterHeader
          num="7"
          audience="LANJUTAN · KHUSUS ADMIN"
          audienceTone="amber"
          title="Form Builder, Penanda Kalender & Instansi"
          subtitle="Membuat formulir survei/pengawasan baru tanpa menyentuh kode program, menandai agenda penting kalender, serta mengatur data Kepala BPS."
        />

        <Text style={styles.sectionHeading}>
          A. Perpustakaan Template Form & Form Builder (Menu Template Form)
        </Text>
        <Text style={styles.paragraph}>
          Buka menu Template Form di sidebar kiri (atau tombol Perpustakaan
          Template Form di Panel Admin) untuk membuat berbagai layout kuesioner
          kegiatan secara mandiri:
        </Text>
        <View style={styles.stepList}>
          <StepItem
            num={1}
            title="Buat Template Baru atau Duplikat Template yang Ada"
            desc="Klik 'Buat Template Baru' untuk membuka Editor 2 Kolom layar penuh, atau klik 'Duplikat' pada template lama untuk membuat variasi kegiatan baru dengan cepat."
          />
          <StepItem
            num={2}
            title="Susun Daftar Pertanyaan (Kolom Kiri — Tab 1)"
            desc="Tambahkan pertanyaan sesuai kebutuhan: Wilayah Garut (Kec/Desa/SLS), Teks Singkat, Paragraf, Pilihan Tunggal (Radio), Centang Banyak, atau Angka. Anda dapat mengatur urutan, status wajib/opsional, serta aturan lompat pertanyaan (skip logic)."
          />
          <StepItem
            num={3}
            title="Rangkai Template Narasi Auto-LHP (Kolom Kiri — Tab 2)"
            desc="Ketik kalimat narasi LHP baku (misal berformat strip '- Mengunjungi petugas...'), lalu cukup KLIK chip variabel {{kode}} di atas kotak teks untuk menyisipkan isian pegawai secara otomatis."
          />
          <StepItem
            num={4}
            title="Uji di Live Preview (Kolom Kanan) lalu Simpan"
            desc="Gunakan tab 'Hasil LHP' untuk melihat hasil narasi otomatis, dan tab 'Simulasi Form' untuk mencoba mengisi langsung seperti tampilan pegawai. Setelah disimpan, template langsung muncul di dropdown Format Form pada Tab Tim & Kegiatan!"
          />
        </View>

        <Callout
          type="info"
          title="PROTEKSI ANTI LUPA SIMPAN"
          text="Selama ada perubahan yang belum disimpan, indikator 'Belum disimpan' akan muncul di bagian atas editor. Jika tidak sengaja berpindah menu atau menutup tab browser, sistem otomatis menampilkan peringatan konfirmasi agar desain form tidak hilang."
        />

        <Text style={styles.sectionHeading}>
          B. Penanda Kalender & Pengaturan Kepala BPS
        </Text>
        <View style={styles.grid2}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Tab Penanda Kalender</Text>
            <Text style={styles.cardText}>
              Buat pengingat agenda kantor (misal: Rapat Evaluasi atau Fokus
              Kegiatan) untuk rentang tanggal tertentu dengan cakupan Global
              (semua pegawai), Per Tim, atau Per Pegawai (bisa pilih banyak
              orang sekaligus).
            </Text>
          </View>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Tab Pengaturan Instansi</Text>
            <Text style={styles.cardText}>
              Atur Jabatan, Nama Lengkap, dan NIP Kepala BPS Kabupaten Garut.
              Perubahan di sini otomatis memperbarui kolom "Mengetahui" pada
              seluruh cetakan Form SPKRT & dokumen terkait.
            </Text>
          </View>
        </View>
      </GuidePage>

      {/* ==================== HALAMAN 12: BAB 8 FAQ & PENUTUP ==================== */}
      <GuidePage pageNum={12} tag="BAB 8 · TANYA JAWAB (FAQ)">
        <ChapterHeader
          num="8"
          audience="BANTUAN CEPAT"
          title="Tanya Jawab yang Sering Muncul (FAQ)"
          subtitle="Solusi cepat untuk kendala ringan yang mungkin ditemui Bapak/Ibu saat menggunakan SIPANDU sehari-hari."
        />

        {[
          [
            "1. Saya lupa password akun saya, harus bagaimana?",
            "Hubungi Admin SIPANDU di kantor untuk mereset password Anda. Setelah direset dan berhasil masuk, Anda bisa mengganti password sendiri di menu Profil agar lebih mudah diingat.",
          ],
          [
            "2. Kenapa saya tidak bisa membuat LHP di tanggal tertentu?",
            "Periksa Kalender Saya terlebih dahulu. Sistem menerapkan aturan 1 pegawai maksimal 1 LHP per tanggal. Jika sudah ada LHP di tanggal itu, Anda cukup mengedit LHP yang sudah ada.",
          ],
          [
            "3. Tanda tangan saya belum muncul di hasil PDF / Word LHP?",
            "Buka menu Profil & Tanda Tangan, lalu pastikan tanda tangan digital sudah dicoret/diunggah dan ditekan tombol Simpan. Setelah tersimpan, unduh ulang LHP-nya — tanda tangan akan langsung muncul.",
          ],
          [
            "4. Di Form SPKRT 2027 ada kolom 'Nama KRT' dan 'Saran', apakah wajib diisi?",
            "Tidak wajib. Semua kolom yang bertuliskan 'Boleh dikosongkan' memang opsional dan dapat langsung dilewati jika tidak diperlukan.",
          ],
          [
            "5. Tombol biru 'Pasang' di atas layar HP saya kok sudah tidak muncul?",
            "Artinya aplikasi SIPANDU sudah terpasang di HP Anda, atau Anda sedang membukanya langsung dari ikon aplikasi SIPANDU (bukan dari browser). Itu tanda instalasi sudah berhasil!",
          ],
          [
            "6. Kalau ada foto baru dari HP lain atau update aplikasi, apakah perlu install ulang?",
            "Tidak perlu sama sekali! Semua data foto, LHP, template form baru, maupun pembaruan fitur otomatis sinkron begitu aplikasi dibuka.",
          ],
          [
            "7. Saat di desa tiba-tiba sinyal internet hilang, apa yang terjadi?",
            "Akan tampil halaman informasi 'Koneksi Internet Terputus' dengan tombol Coba Muat Ulang. Anda tetap bisa memotret dengan kamera HP biasa terlebih dahulu, lalu melampirkannya lewat menu Galeri saat sinyal kembali.",
          ],
          [
            "8. Apakah foto dokumentasi dan tanda tangan saya aman di SIPANDU?",
            "Ya, aman. Seluruh berkas tanda tangan dan foto dokumentasi bersifat privat dan hanya dapat dibuka oleh pemilik akun serta pengawas yang berwenang setelah login.",
          ],
        ].map(([q, a], i) => (
          <View key={i} style={styles.faqCard}>
            <Text style={styles.faqQ}>{q}</Text>
            <Text style={styles.faqA}>{a}</Text>
          </View>
        ))}

        <View
          style={{
            marginTop: 8,
            backgroundColor: C.navy,
            borderRadius: 10,
            paddingVertical: 11,
            paddingHorizontal: 14,
            flexDirection: "row",
            justifyContent: "space-between",
            alignItems: "center",
          }}
        >
          <View>
            <Text
              style={{
                color: C.white,
                fontSize: 9.5,
                fontFamily: "Helvetica-Bold",
              }}
            >
              Selamat Bertugas bersama SIPANDU!
            </Text>
            <Text style={{ color: "#BAE6FD", fontSize: 8, marginTop: 2 }}>
              Badan Pusat Statistik Kabupaten Garut · https://lhp-bpsgarut.vercel.app/
            </Text>
          </View>
          <Text
            style={{
              color: "#E0F2FE",
              fontSize: 8,
              fontFamily: "Helvetica-Bold",
            }}
          >
            Rifky Maulana Putra · 2026
          </Text>
        </View>
      </GuidePage>
    </Document>
  );
}

async function main() {
  const buffer = await renderToBuffer(React.createElement(UserGuidePdf));
  const outPath = path.join(
    process.cwd(),
    "Panduan_Pengguna_SIPANDU_BPS_Garut.pdf"
  );
  fs.writeFileSync(outPath, buffer);
  console.log(
    `PDF Panduan Pengguna berhasil dibuat: ${outPath} (${Math.round(buffer.length / 1024)} KB)`
  );
}

main().catch((err) => {
  console.error("Gagal membuat PDF panduan:", err);
  process.exit(1);
});
