import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import ExcelJS from "exceljs";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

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
 * Kolom yang didukung:
 * username, password, nama, nip, jabatan, role (ADMIN|PIMPINAN|PEGAWAI), tim (kode tim dipisah ; atau , misal "SPKRT:LEADER;SE2026")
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
        { error: "Format file harus Excel (.xlsx). Silakan unduh template Excel yang tersedia." },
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

    // Baca baris header (baris 1)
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
      if (rowNumber === 1) return; // lewati header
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

    // Load semua tim untuk pemetaan kode tim
    const allTeams = await db.select().from(teams);
    const teamByCode = new Map(
      allTeams.map((t) => [t.code.toUpperCase(), t.id])
    );

    const results = {
      total: rows.length,
      created: 0,
      skipped: 0,
      errors: [] as Array<{ row: number; username: string; message: string }>,
    };

    for (const r of rows) {
      const rowNum = r.rowNum;
      const username = (r.username || "").trim().toLowerCase();
      const name = (r.nama || r.name || "").trim();
      const password = (r.password || "").trim() || "Sipandu2026!";
      const nip = (r.nip || "").trim() || null;
      const jabatan = (r.jabatan || "").trim() || null;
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

      if (password.length < 5) {
        results.errors.push({
          row: rowNum,
          username,
          message: "Password minimal 5 karakter",
        });
        continue;
      }

      const existing = await db
        .select({ id: users.id })
        .from(users)
        .where(eq(users.username, username))
        .limit(1);

      if (existing.length > 0) {
        results.skipped++;
        continue;
      }

      const passwordHash = await bcrypt.hash(password, 10);
      const [created] = await db
        .insert(users)
        .values({
          username,
          passwordHash,
          name,
          nip,
          jabatan,
          role,
          isActive: true,
        })
        .returning({ id: users.id });

      // Parse kolom tim: misal "SPKRT:LEADER;SE2026" atau "SPKRT, SE2026"
      const rawTeams = (r.tim || r.teams || "").trim();
      if (rawTeams) {
        const tokens = rawTeams
          .split(/[,;]+/)
          .map((t) => t.trim())
          .filter(Boolean);

        const assignments: Array<{
          teamId: string;
          userId: string;
          teamRole: "LEADER" | "MEMBER";
        }> = [];

        for (const token of tokens) {
          const [codePart, rolePart] = token.split(":").map((s) => s.trim());
          const teamId = teamByCode.get((codePart || "").toUpperCase());
          if (teamId) {
            const teamRole =
              rolePart?.toUpperCase() === "LEADER" ||
              rolePart?.toUpperCase() === "KETUA"
                ? "LEADER"
                : "MEMBER";
            assignments.push({
              teamId,
              userId: created.id,
              teamRole,
            });
          }
        }

        if (assignments.length > 0) {
          await db
            .insert(teamMembers)
            .values(assignments)
            .onConflictDoNothing();
        }
      }

      results.created++;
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
