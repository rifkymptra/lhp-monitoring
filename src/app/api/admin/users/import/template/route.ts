import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const activeTeams = await db
    .select({
      code: teams.code,
      name: teams.name,
    })
    .from(teams)
    .where(eq(teams.isActive, true))
    .orderBy(asc(teams.code));

  const sampleTeam1 = activeTeams[0]?.code || "SPKRT";
  const sampleTeam2 = activeTeams[1]?.code || "SE2026";
  const sampleCombo =
    activeTeams.length >= 2
      ? `${sampleTeam1}:LEADER;${sampleTeam2}`
      : `${sampleTeam1}:LEADER`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SIPANDU BPS Kabupaten Garut";
  workbook.created = new Date();

  // Sheet 1: Data Pegawai
  const sheet = workbook.addWorksheet("Data Pegawai", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "username", key: "username", width: 20 },
    { header: "password", key: "password", width: 18 },
    { header: "nama", key: "nama", width: 28 },
    { header: "nip", key: "nip", width: 22 },
    { header: "jabatan", key: "jabatan", width: 24 },
    { header: "role", key: "role", width: 14 },
    { header: "tim", key: "tim", width: 28 },
  ];

  // Style header
  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0369A1" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FF0284C7" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // Format kolom NIP & password sebagai teks agar Excel tidak mengubah NIP 18 digit menjadi notasi ilmiah
  sheet.getColumn("nip").numFmt = "@";
  sheet.getColumn("password").numFmt = "@";

  const sampleRows = [
    {
      username: "budi.santoso",
      password: "Sipandu2026!",
      nama: "Budi Santoso",
      nip: "199001012015011001",
      jabatan: "Statistisi Muda",
      role: "PEGAWAI",
      tim: sampleCombo,
    },
    {
      username: "siti.rahma",
      password: "Sipandu2026!",
      nama: "Siti Rahmawati",
      nip: "199505122020122003",
      jabatan: "Statistisi Pertama",
      role: "PEGAWAI",
      tim: sampleTeam1,
    },
    {
      username: "kepala.bps",
      password: "Sipandu2026!",
      nama: "Kepala BPS Kabupaten Garut",
      nip: "197501011999031002",
      jabatan: "Kepala BPS",
      role: "PIMPINAN",
      tim: "",
    },
  ];

  for (const r of sampleRows) {
    const added = sheet.addRow(r);
    added.eachCell((cell, colNumber) => {
      cell.border = {
        top: { style: "thin", color: { argb: "FFE2E8F0" } },
        bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
        left: { style: "thin", color: { argb: "FFE2E8F0" } },
        right: { style: "thin", color: { argb: "FFE2E8F0" } },
      };
      if (colNumber === 4) {
        cell.numFmt = "@";
      }
    });
  }

  // Sheet 2: Petunjuk Pengisian & Daftar Kode Tim Aktif
  const guide = workbook.addWorksheet("Petunjuk Pengisian");
  guide.columns = [
    { header: "Kolom / Topik", key: "col", width: 22 },
    { header: "Keterangan", key: "desc", width: 72 },
  ];
  const guideHeader = guide.getRow(1);
  guideHeader.height = 22;
  guideHeader.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" } };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0F172A" },
    };
  });

  guide.addRows([
    {
      col: "username (Wajib)",
      desc: "Huruf kecil/angka/titik/strip/underscore, minimal 5 karakter, tanpa spasi. Username yang sudah terdaftar otomatis dilewati.",
    },
    {
      col: "password (Wajib)",
      desc: "Password awal akun (minimal 5 karakter, wajib diisi). Disarankan gunakan password unik per pegawai.",
    },
    {
      col: "nama (Wajib)",
      desc: "Nama lengkap pegawai (beserta gelar jika diperlukan untuk tanda tangan LHP).",
    },
    {
      col: "nip",
      desc: "NIP pegawai (opsional). Kolom sudah diformat sebagai Teks agar 18 digit tidak terpotong.",
    },
    {
      col: "jabatan",
      desc: "Jabatan pegawai (opsional), misal Statistisi Ahli Pertama.",
    },
    {
      col: "role",
      desc: "Pilihan: PEGAWAI (bawaan), PIMPINAN, atau ADMIN.",
    },
    {
      col: "tim",
      desc: "Kode tim kegiatan (opsional). Pisahkan beberapa tim dengan tanda titik koma (;) atau koma (,). Tambahkan :LEADER di belakang kode untuk menjadikan Ketua Tim (contoh: SPKRT:LEADER;SE2026).",
    },
    { col: "", desc: "" },
    {
      col: "KODE TIM AKTIF SAAT INI",
      desc: "Gunakan kode di bawah ini pada kolom 'tim' di sheet Data Pegawai:",
    },
  ]);

  if (activeTeams.length === 0) {
    guide.addRow({
      col: "(Belum ada tim aktif)",
      desc: "Buat tim terlebih dahulu di Panel Admin -> Tim & Kegiatan.",
    });
  } else {
    for (const t of activeTeams) {
      guide.addRow({ col: t.code, desc: t.name });
    }
  }

  const arrayBuffer = await workbook.xlsx.writeBuffer();
  const buffer = Buffer.from(arrayBuffer);

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition":
        'attachment; filename="template-import-pegawai-sipandu.xlsx"',
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "no-store",
    },
  });
}
