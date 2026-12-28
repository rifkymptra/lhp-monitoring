import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { and, asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

/**
 * GET /api/calendar/plans/import/template?teamId=...&month=YYYY-MM
 * Mengunduh template Excel (.xlsx) jadwal rencana yang sudah pra-isi daftar anggota tim.
 */
export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const teamId = searchParams.get("teamId")?.trim() || "";
  const monthParam = searchParams.get("month")?.trim() || "";

  if (!teamId || !isValidUuid(teamId)) {
    return NextResponse.json(
      { error: "Pilih tim/kegiatan yang valid terlebih dahulu" },
      { status: 400 }
    );
  }

  const canManage =
    currentUser.role === "ADMIN" || currentUser.ledTeamIds.includes(teamId);
  if (!canManage) {
    return NextResponse.json(
      { error: "Hanya Admin atau Ketua Tim terkait yang dapat mengunduh template jadwal" },
      { status: 403 }
    );
  }

  const [team] = await db
    .select({ id: teams.id, code: teams.code, name: teams.name, isActive: teams.isActive })
    .from(teams)
    .where(eq(teams.id, teamId))
    .limit(1);

  if (!team || !team.isActive) {
    return NextResponse.json(
      { error: "Tim/kegiatan tidak ditemukan atau tidak aktif" },
      { status: 404 }
    );
  }

  const members = await db
    .select({
      username: users.username,
      name: users.name,
      teamRole: teamMembers.teamRole,
    })
    .from(teamMembers)
    .innerJoin(users, eq(teamMembers.userId, users.id))
    .where(and(eq(teamMembers.teamId, teamId), eq(users.isActive, true)))
    .orderBy(asc(users.name));

  const now = new Date();
  const validMonth = /^\d{4}-\d{2}$/.test(monthParam)
    ? monthParam
    : `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const [yNum, mNum] = validMonth.split("-").map(Number);
  const monthLabel = `${MONTH_NAMES[(mNum || 1) - 1]} ${yNum}`;

  const workbook = new ExcelJS.Workbook();
  workbook.creator = "SIPANDU BPS Kabupaten Garut";
  workbook.created = new Date();

  // Sheet 1: Jadwal Rencana (pra-isi anggota tim)
  const sheet = workbook.addWorksheet("Jadwal Rencana", {
    views: [{ state: "frozen", ySplit: 1 }],
  });

  sheet.columns = [
    { header: "username", key: "username", width: 24 },
    { header: "nama_pegawai", key: "nama_pegawai", width: 30 },
    { header: "tanggal", key: "tanggal", width: 24 },
    { header: "lokasi_catatan", key: "lokasi_catatan", width: 40 },
  ];

  const headerRow = sheet.getRow(1);
  headerRow.height = 24;
  headerRow.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    cell.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF6D28D9" },
    };
    cell.alignment = { vertical: "middle", horizontal: "center" };
    cell.border = {
      top: { style: "thin", color: { argb: "FFCBD5E1" } },
      bottom: { style: "thin", color: { argb: "FF5B21B6" } },
      left: { style: "thin", color: { argb: "FFCBD5E1" } },
      right: { style: "thin", color: { argb: "FFCBD5E1" } },
    };
  });

  // Format teks murni pada kolom username & tanggal agar Excel tidak mengubah format angka/tanggal
  sheet.getColumn("username").numFmt = "@";
  sheet.getColumn("tanggal").numFmt = "@";
  sheet.getColumn("lokasi_catatan").numFmt = "@";

  if (members.length > 0) {
    members.forEach((m, idx) => {
      const row = sheet.addRow({
        username: m.username,
        nama_pegawai: m.name,
        tanggal: "",
        lokasi_catatan: "",
      });
      row.height = 21;
      const bg = idx % 2 === 0 ? "FFFFFFFF" : "FFF8FAFC";
      row.eachCell((cell, colNumber) => {
        cell.font = {
          size: 10.5,
          color: { argb: colNumber <= 2 ? "FF334155" : "FF0F172A" },
        };
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: colNumber <= 2 ? "FFF1F5F9" : bg },
        };
        cell.border = {
          top: { style: "thin", color: { argb: "FFE2E8F0" } },
          bottom: { style: "thin", color: { argb: "FFE2E8F0" } },
          left: { style: "thin", color: { argb: "FFE2E8F0" } },
          right: { style: "thin", color: { argb: "FFE2E8F0" } },
        };
      });
    });
  } else {
    sheet.addRow({
      username: "contoh.pegawai",
      nama_pegawai: "Contoh Nama Pegawai",
      tanggal: "1, 15",
      lokasi_catatan: "Desa Cintakarya, Kecamatan Samarang",
    });
  }

  // Sheet 2: Panduan Pengisian
  const guide = workbook.addWorksheet("Panduan Pengisian");
  guide.columns = [
    { header: "Kolom / Topik", key: "topic", width: 26 },
    { header: "Penjelasan", key: "desc", width: 78 },
  ];
  const gHeader = guide.getRow(1);
  gHeader.height = 24;
  gHeader.eachCell((c) => {
    c.font = { bold: true, color: { argb: "FFFFFFFF" }, size: 11 };
    c.fill = {
      type: "pattern",
      pattern: "solid",
      fgColor: { argb: "FF0369A1" },
    };
    c.alignment = { vertical: "middle", horizontal: "left" };
  });

  const guideRows = [
    ["Tim / Kegiatan", `[${team.code}] ${team.name}`],
    ["Bulan Target Default", `${monthLabel} (${validMonth})`],
    [
      "username",
      "Username akun SIPANDU pegawai (sudah terisi otomatis sesuai anggota tim). Jangan diubah.",
    ],
    [
      "nama_pegawai",
      "Hanya sebagai bantu baca nama pegawai agar tidak salah mengisi baris.",
    ],
    [
      "tanggal",
      `Boleh diisi angka tanggal dipisah koma (misal: "1, 15" → otomatis menjadi 1 & 15 ${monthLabel}), ATAU tanggal lengkap format YYYY-MM-DD (misal: "${validMonth}-01, ${validMonth}-15"). Kosongkan bila pegawai tidak dijadwalkan bulan ini.`,
    ],
    [
      "lokasi_catatan (Opsional)",
      'Boleh dikosongkan. Jika diisi nama Desa/Kecamatan Garut (misal: "Desa Cintakarya, Kecamatan Samarang"), maka saat pegawai menekan "Lanjutkan Jadi LHP", dropdown Kecamatan & Desa di form akan ikut terisi otomatis!',
    ],
    [
      "Lokasi Berbeda per Tanggal",
      "Jika 1 pegawai memiliki lokasi berbeda di tanggal 1 dan tanggal 15, cukup tulis dalam 2 baris terpisah dengan username yang sama.",
    ],
    [
      "Perlindungan Bentrok",
      "Tanggal yang sudah memiliki LHP atau sudah ditandai oleh Tim lain otomatis dilewati (tidak tertimpa) dan dilaporkan pada layar pratinjau.",
    ],
  ];

  for (const [topic, desc] of guideRows) {
    const r = guide.addRow({ topic, desc });
    r.getCell(1).font = { bold: true, size: 10.5 };
    r.getCell(2).alignment = { wrapText: true, vertical: "top" };
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const safeCode = team.code.replace(/[^A-Za-z0-9_-]+/g, "_");
  const filename = `Template_Jadwal_${safeCode}_${validMonth}.xlsx`;

  return new NextResponse(Buffer.from(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
      "Content-Disposition": `attachment; filename="${filename}"`,
      "Cache-Control": "no-store",
    },
  });
}
