import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import ExcelJS from "exceljs";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

export const maxDuration = 60;

interface RawImportRow {
  rowNum: number;
  username?: string;
  password?: string;
  nama?: string;
  name?: string;
  nip?: string;
  jabatan?: string;
  role?: string;
  tim?: string;
  teams?: string;
}

const MAX_EXCEL_BYTES = 5 * 1024 * 1024; // 5 MB
const MAX_IMPORT_ROWS = 500;
const BCRYPT_BATCH_SIZE = 10;

function cellValueToString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "string") return val.trim();
  if (typeof val === "number" || typeof val === "boolean") {
    return String(val).trim();
  }
  if (val instanceof Date) {
    return val.toISOString();
  }
  if (typeof val === "object") {
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => r.text)
        .join("")
        .trim();
    }
    if ("text" in val && typeof val.text === "string") {
      return val.text.trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }
  return "";
}

/**
 * Import Massal Pegawai khusus dari file Excel (.xlsx)
 * - Preload seluruh username & tim dalam 1 gelombang paralel (bebas N+1 query)
 * - Hash password secara paralel per batch & bulk-insert agar cepat dan bebas timeout 504
 */
export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File Excel (.xlsx) wajib diunggah" },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    if (!fileName.endsWith(".xlsx")) {
      return NextResponse.json(
        {
          error:
            "Format file harus Excel (.xlsx). Silakan unduh template Excel yang tersedia.",
        },
        { status: 400 }
      );
    }

    if (file.size > MAX_EXCEL_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file Excel maksimal 5MB" },
        { status: 400 }
      );
    }

    const arrayBuffer = await file.arrayBuffer();
    const headerBytes = new Uint8Array(arrayBuffer.slice(0, 4));
    // Validasi magic bytes ZIP/XLSX (PK\x03\x04)
    if (
      headerBytes.length < 4 ||
      headerBytes[0] !== 0x50 ||
      headerBytes[1] !== 0x4b ||
      headerBytes[2] !== 0x03 ||
      headerBytes[3] !== 0x04
    ) {
      return NextResponse.json(
        { error: "File bukan dokumen Excel (.xlsx) yang valid" },
        { status: 400 }
      );
    }

    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(arrayBuffer);

    const worksheet =
      workbook.getWorksheet("Data Pegawai") || workbook.worksheets[0];

    if (!worksheet) {
      return NextResponse.json(
        { error: "Sheet data tidak ditemukan di file Excel" },
        { status: 400 }
      );
    }

    const headerRow = worksheet.getRow(1);
    const colKeyByIndex = new Map<number, string>();
    headerRow.eachCell({ includeEmpty: false }, (cell, colNumber) => {
      const key = cellValueToString(cell.value).toLowerCase();
      if (key) colKeyByIndex.set(colNumber, key);
    });

    if (colKeyByIndex.size === 0) {
      return NextResponse.json(
        { error: "Baris header pada file Excel kosong" },
        { status: 400 }
      );
    }

    const rows: RawImportRow[] = [];
    worksheet.eachRow({ includeEmpty: false }, (row, rowNumber) => {
      if (rowNumber === 1) return;
      const record: Record<string, string> = {};
      let hasAnyValue = false;
      for (const [colIdx, key] of colKeyByIndex.entries()) {
        const val = cellValueToString(row.getCell(colIdx).value);
        if (val) hasAnyValue = true;
        record[key] = val;
      }
      if (hasAnyValue) {
        rows.push({
          rowNum: rowNumber,
          ...(record as Omit<RawImportRow, "rowNum">),
        });
      }
    });

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "File Excel kosong atau tidak memiliki baris data" },
        { status: 400 }
      );
    }

    if (rows.length > MAX_IMPORT_ROWS) {
      return NextResponse.json(
        {
          error: `Maksimal ${MAX_IMPORT_ROWS} baris pegawai per sekali impor (file ini berisi ${rows.length} baris). Bagi file menjadi beberapa bagian.`,
        },
        { status: 400 }
      );
    }

    // Preload seluruh tim & username eksisting dalam 1 batch paralel (bebas N+1)
    const [allTeams, existingUserRows] = await Promise.all([
      db.select({ id: teams.id, code: teams.code }).from(teams),
      db.select({ username: users.username }).from(users),
    ]);

    const teamByCode = new Map(
      allTeams.map((t) => [t.code.toUpperCase(), t.id])
    );
    const knownUsernames = new Set(
      existingUserRows.map((u) => u.username.toLowerCase())
    );

    const results = {
      total: rows.length,
      created: 0,
      skipped: 0,
      errors: [] as Array<{ row: number; username: string; message: string }>,
    };

    interface ValidPreparedRow {
      username: string;
      password: string;
      name: string;
      nip: string | null;
      jabatan: string | null;
      role: "ADMIN" | "PIMPINAN" | "PEGAWAI";
      teamAssignments: Array<{ teamId: string; teamRole: "LEADER" | "MEMBER" }>;
    }

    const prepared: ValidPreparedRow[] = [];

    for (const r of rows) {
      const rowNum = r.rowNum;
      const username = (r.username || "").trim().toLowerCase();
      const name = (r.nama || r.name || "").trim();
      const password = (r.password || "").trim();
      const nip = (r.nip || "").trim().slice(0, 40) || null;
      const jabatan = (r.jabatan || "").trim().slice(0, 120) || null;
      const rawRole = (r.role || "PEGAWAI").trim().toUpperCase();
      const role: "ADMIN" | "PIMPINAN" | "PEGAWAI" =
        rawRole === "ADMIN" || rawRole === "PIMPINAN" ? rawRole : "PEGAWAI";

      if (!username || !name) {
        results.errors.push({
          row: rowNum,
          username: username || "(kosong)",
          message: "Username dan nama wajib diisi",
        });
        continue;
      }

      if (!/^[a-z0-9._-]{5,64}$/.test(username)) {
        results.errors.push({
          row: rowNum,
          username,
          message:
            "Format username tidak valid (minimal 5 karakter, tanpa spasi)",
        });
        continue;
      }

      if (!password || password.length < 5) {
        results.errors.push({
          row: rowNum,
          username,
          message: "Password wajib diisi (minimal 5 karakter)",
        });
        continue;
      }

      if (knownUsernames.has(username)) {
        results.skipped++;
        continue;
      }
      knownUsernames.add(username);

      const rawTeams = (r.tim || r.teams || "").trim();
      const teamAssignments: Array<{
        teamId: string;
        teamRole: "LEADER" | "MEMBER";
      }> = [];
      if (rawTeams) {
        const tokens = rawTeams
          .split(/[,;]+/)
          .map((t) => t.trim())
          .filter(Boolean);

        const seenTeamIds = new Set<string>();
        for (const token of tokens) {
          const [codePart, rolePart] = token.split(":").map((s) => s.trim());
          const teamId = teamByCode.get((codePart || "").toUpperCase());
          if (teamId && !seenTeamIds.has(teamId)) {
            seenTeamIds.add(teamId);
            const teamRole =
              rolePart?.toUpperCase() === "LEADER" ||
              rolePart?.toUpperCase() === "KETUA"
                ? "LEADER"
                : "MEMBER";
            teamAssignments.push({ teamId, teamRole });
          }
        }
      }

      prepared.push({
        username,
        password,
        name: name.slice(0, 150),
        nip,
        jabatan,
        role,
        teamAssignments,
      });
    }

    // Hash password per batch paralel & bulk-insert dalam transaksi per chunk
    for (let i = 0; i < prepared.length; i += BCRYPT_BATCH_SIZE) {
      const chunk = prepared.slice(i, i + BCRYPT_BATCH_SIZE);
      const hashedChunk = await Promise.all(
        chunk.map(async (item) => ({
          ...item,
          passwordHash: await bcrypt.hash(item.password, 10),
        }))
      );

      await db.transaction(async (tx) => {
        const insertedUsers = await tx
          .insert(users)
          .values(
            hashedChunk.map((item) => ({
              username: item.username,
              passwordHash: item.passwordHash,
              name: item.name,
              nip: item.nip,
              jabatan: item.jabatan,
              role: item.role,
              isActive: true,
            }))
          )
          .onConflictDoNothing({ target: users.username })
          .returning({ id: users.id, username: users.username });

        const idByUsername = new Map(
          insertedUsers.map((u) => [u.username.toLowerCase(), u.id])
        );

        const memberRows: Array<{
          teamId: string;
          userId: string;
          teamRole: "LEADER" | "MEMBER";
        }> = [];
        for (const item of hashedChunk) {
          const userId = idByUsername.get(item.username);
          if (!userId) continue;
          for (const a of item.teamAssignments) {
            memberRows.push({
              teamId: a.teamId,
              userId,
              teamRole: a.teamRole,
            });
          }
        }

        if (memberRows.length > 0) {
          await tx
            .insert(teamMembers)
            .values(memberRows)
            .onConflictDoNothing();
        }

        results.created += insertedUsers.length;
        results.skipped += hashedChunk.length - insertedUsers.length;
      });
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "USER_IMPORT",
      targetType: "user",
      details: {
        fileName: file.name,
        total: results.total,
        created: results.created,
        skipped: results.skipped,
        errorCount: results.errors.length,
      },
      req,
    });

    return NextResponse.json(results);
  } catch (err) {
    console.error("Bulk import error:", err);
    return NextResponse.json(
      { error: "Gagal memproses file Excel (.xlsx)" },
      { status: 500 }
    );
  }
}
