import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import * as XLSX from "xlsx";
import Papa from "papaparse";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

interface RawImportRow {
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

/**
 * Import Massal Pegawai dari CSV atau Excel (.xlsx / .xls)
 * Kolom yang didukung:
 * username, password, nama, nip, jabatan, role (ADMIN|PIMPINAN|PEGAWAI), tim (kode tim dipisah koma, misal "SPKRT:LEADER,SE2026")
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
        { error: "File CSV atau Excel wajib diunggah" },
        { status: 400 }
      );
    }

    const fileName = file.name.toLowerCase();
    let rows: RawImportRow[] = [];

    if (fileName.endsWith(".csv")) {
      const text = await file.text();
      const parsed = Papa.parse<RawImportRow>(text, {
        header: true,
        skipEmptyLines: true,
        transformHeader: (h) => h.trim().toLowerCase(),
      });
      rows = parsed.data;
    } else if (fileName.endsWith(".xlsx") || fileName.endsWith(".xls")) {
      const buffer = Buffer.from(await file.arrayBuffer());
      const workbook = XLSX.read(buffer, { type: "buffer" });
      const sheetName = workbook.SheetNames[0];
      const sheet = workbook.Sheets[sheetName];
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: "",
      });
      rows = rawJson.map((r) => {
        const normalized: Record<string, string> = {};
        for (const [k, v] of Object.entries(r)) {
          normalized[k.trim().toLowerCase()] = String(v ?? "").trim();
        }
        return normalized as RawImportRow;
      });
    } else {
      return NextResponse.json(
        { error: "Format file harus .csv, .xlsx, atau .xls" },
        { status: 400 }
      );
    }

    if (rows.length === 0) {
      return NextResponse.json(
        { error: "File kosong atau tidak memiliki baris data" },
        { status: 400 }
      );
    }

    // Load semua tim aktif untuk pemetaan kode tim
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

    for (let i = 0; i < rows.length; i++) {
      const rowNum = i + 2; // baris 1 header
      const r = rows[i];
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

      if (!/^[a-z0-9._-]{3,64}$/.test(username)) {
        results.errors.push({
          row: rowNum,
          username,
          message: "Format username tidak valid (minimal 3 karakter, tanpa spasi)",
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

      // Parse kolom tim: misal "SPKRT:LEADER, SE2026" atau "SPKRT;SE2026"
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

    return NextResponse.json(results);
  } catch (err) {
    console.error("Bulk import error:", err);
    return NextResponse.json(
      { error: "Gagal memproses file import" },
      { status: 500 }
    );
  }
}
