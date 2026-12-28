import { NextResponse } from "next/server";
import ExcelJS from "exceljs";
import { and, eq, inArray } from "drizzle-orm";
import { db } from "@/db";
import { calendarPlans, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";

export const maxDuration = 60;

const MAX_UPLOAD_BYTES = 5 * 1024 * 1024; // 5 MB

function cellToRawString(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (val instanceof Date) {
    // Gunakan UTC agar tidak bergeser hari oleh timezone server
    const y = val.getUTCFullYear();
    const m = String(val.getUTCMonth() + 1).padStart(2, "0");
    const d = String(val.getUTCDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  if (typeof val === "object") {
    if ("text" in val && typeof val.text === "string") return val.text.trim();
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => r.text || "")
        .join("")
        .trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return cellToRawString(val.result as ExcelJS.CellValue);
    }
  }
  return String(val).trim();
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 2020 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const maxDay = new Date(y, m, 0).getDate();
  return d <= maxDay;
}

function parseDatesFromCell(
  cellValue: ExcelJS.CellValue,
  targetYear: number,
  targetMonth: number
): { dates: string[]; invalidTokens: string[] } {
  if (cellValue instanceof Date) {
    const y = cellValue.getUTCFullYear();
    const m = cellValue.getUTCMonth() + 1;
    const d = cellValue.getUTCDate();
    if (isValidCalendarDate(y, m, d)) {
      return {
        dates: [`${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`],
        invalidTokens: [],
      };
    }
    return { dates: [], invalidTokens: [cellValue.toISOString()] };
  }

  const raw = cellToRawString(cellValue);
  if (!raw) return { dates: [], invalidTokens: [] };

  const tokens = raw
    .split(/[,;]+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const dates: string[] = [];
  const invalidTokens: string[] = [];

  for (const tok of tokens) {
    // 1) Angka tanggal pendek: "1", "15", "05"
    if (/^\d{1,2}$/.test(tok)) {
      const day = Number(tok);
      if (isValidCalendarDate(targetYear, targetMonth, day)) {
        dates.push(
          `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(day).padStart(2, "0")}`
        );
      } else {
        invalidTokens.push(tok);
      }
      continue;
    }

    // 2) Format ISO: YYYY-MM-DD atau YYYY/MM/DD
    const isoMatch = tok.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})$/);
    if (isoMatch) {
      const y = Number(isoMatch[1]);
      const m = Number(isoMatch[2]);
      const d = Number(isoMatch[3]);
      if (isValidCalendarDate(y, m, d)) {
        dates.push(
          `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
        );
      } else {
        invalidTokens.push(tok);
      }
      continue;
    }

    // 3) Format Indonesia: DD/MM/YYYY atau DD-MM-YYYY
    const idMatch = tok.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})$/);
    if (idMatch) {
      const d = Number(idMatch[1]);
      const m = Number(idMatch[2]);
      const y = Number(idMatch[3]);
      if (isValidCalendarDate(y, m, d)) {
        dates.push(
          `${y}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`
        );
      } else {
        invalidTokens.push(tok);
      }
      continue;
    }

    invalidTokens.push(tok);
  }

  return { dates: Array.from(new Set(dates)), invalidTokens };
}

type PlanImportItemStatus =
  | "READY"
  | "UPDATE_SAME_TEAM"
  | "CONFLICT_LHP"
  | "CONFLICT_OTHER_TEAM";

interface ParsedPlanItem {
  rowNumber: number;
  userId: string;
  username: string;
  userName: string;
  planDate: string;
  note: string | null;
  status: PlanImportItemStatus;
  reason?: string;
  existingPlanId?: string;
}

/**
 * POST /api/calendar/plans/import
 * FormData:
 * - file: .xlsx
 * - teamId: UUID tim/kegiatan
 * - month: YYYY-MM (bulan target untuk angka tanggal seperti "1, 15")
 * - mode: "preview" | "commit"
 */
export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    const teamId = String(formData.get("teamId") || "").trim();
    const monthParam = String(formData.get("month") || "").trim();
    const mode = String(formData.get("mode") || "preview").trim().toLowerCase();

    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File Excel (.xlsx) wajib diunggah" },
        { status: 400 }
      );
    }

    if (!file.name.toLowerCase().endsWith(".xlsx")) {
      return NextResponse.json(
        { error: "Format file harus Excel (.xlsx)" },
        { status: 400 }
      );
    }

    if (file.size > MAX_UPLOAD_BYTES) {
      return NextResponse.json(
        { error: "Ukuran file maksimal 5 MB" },
        { status: 400 }
      );
    }

    if (!teamId || !isValidUuid(teamId)) {
      return NextResponse.json(
        { error: "Pilih tim/kegiatan yang valid" },
        { status: 400 }
      );
    }

    if (!/^\d{4}-\d{2}$/.test(monthParam)) {
      return NextResponse.json(
        { error: "Bulan target tidak valid (format YYYY-MM)" },
        { status: 400 }
      );
    }

    const canManage =
      currentUser.role === "ADMIN" || currentUser.ledTeamIds.includes(teamId);
    if (!canManage) {
      return NextResponse.json(
        {
          error:
            "Hanya Admin atau Ketua Tim terkait yang dapat mengimpor jadwal untuk tim ini",
        },
        { status: 403 }
      );
    }

    const [targetTeam, allActiveUsers] = await Promise.all([
      db
        .select({
          id: teams.id,
          code: teams.code,
          name: teams.name,
          isActive: teams.isActive,
        })
        .from(teams)
        .where(eq(teams.id, teamId))
        .limit(1)
        .then((r) => r[0]),
      db
        .select({
          id: users.id,
          username: users.username,
          name: users.name,
        })
        .from(users)
        .where(eq(users.isActive, true)),
    ]);

    if (!targetTeam || !targetTeam.isActive) {
      return NextResponse.json(
        { error: "Tim/kegiatan tidak ditemukan atau sudah dinonaktifkan" },
        { status: 400 }
      );
    }

    const [targetYear, targetMonth] = monthParam.split("-").map(Number);

    const workbook = new ExcelJS.Workbook();
    const arrayBuf = await file.arrayBuffer();
    await workbook.xlsx.load(arrayBuf);

    const sheet =
      workbook.getWorksheet("Jadwal Rencana") || workbook.worksheets[0];
    if (!sheet || sheet.rowCount < 2) {
      return NextResponse.json(
        { error: "File Excel kosong atau tidak memiliki baris data" },
        { status: 400 }
      );
    }

    // Baca pemetaan header kolom secara fleksibel
    const headerRow = sheet.getRow(1);
    const colIdx: Record<string, number> = {};
    headerRow.eachCell((cell, colNumber) => {
      const h = cellToRawString(cell.value)
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "_")
        .replace(/^_+|_+$/g, "");
      if (h) colIdx[h] = colNumber;
    });

    const usernameCol = colIdx.username || colIdx.user || 1;
    const namaCol = colIdx.nama_pegawai || colIdx.nama || 2;
    const tanggalCol = colIdx.tanggal || colIdx.tgl || colIdx.tanggal_tugas || 3;
    const noteCol =
      colIdx.lokasi_catatan || colIdx.lokasi || colIdx.catatan || colIdx.tujuan || 4;

    const userByUsername = new Map(
      allActiveUsers.map((u) => [u.username.toLowerCase().trim(), u])
    );
    const usersByName = new Map<string, typeof allActiveUsers>();
    for (const u of allActiveUsers) {
      const key = u.name.toLowerCase().trim();
      const arr = usersByName.get(key) || [];
      arr.push(u);
      usersByName.set(key, arr);
    }

    const rowErrors: Array<{ rowNumber: number; message: string }> = [];
    const candidateMap = new Map<
      string,
      {
        rowNumber: number;
        userId: string;
        username: string;
        userName: string;
        planDate: string;
        note: string | null;
      }
    >();

    sheet.eachRow((row, rowNumber) => {
      if (rowNumber === 1) return;

      const rawUsername = cellToRawString(row.getCell(usernameCol).value);
      const rawName = cellToRawString(row.getCell(namaCol).value);
      const rawDateCell = row.getCell(tanggalCol).value;
      const rawNote = cellToRawString(row.getCell(noteCol).value).slice(0, 255);

      const dateStrCheck = cellToRawString(rawDateCell);
      // Baris tanpa tanggal -> dilewati dengan tenang (pegawai tidak dijadwalkan bulan ini)
      if (!dateStrCheck) return;

      if (!rawUsername && !rawName) {
        rowErrors.push({
          rowNumber,
          message: "Username dan nama pegawai kosong",
        });
        return;
      }

      let matchedUser = rawUsername
        ? userByUsername.get(rawUsername.toLowerCase())
        : undefined;

      if (!matchedUser && rawName) {
        const byName = usersByName.get(rawName.toLowerCase()) || [];
        if (byName.length === 1) {
          matchedUser = byName[0];
        }
      }

      if (!matchedUser) {
        rowErrors.push({
          rowNumber,
          message: `Pegawai "${rawUsername || rawName}" tidak ditemukan atau akun tidak aktif`,
        });
        return;
      }

      const { dates, invalidTokens } = parseDatesFromCell(
        rawDateCell,
        targetYear,
        targetMonth
      );

      if (invalidTokens.length > 0) {
        rowErrors.push({
          rowNumber,
          message: `Tanggal tidak valid untuk ${matchedUser.name}: ${invalidTokens.join(", ")}`,
        });
      }

      for (const planDate of dates) {
        const key = `${matchedUser.id}|${planDate}`;
        candidateMap.set(key, {
          rowNumber,
          userId: matchedUser.id,
          username: matchedUser.username,
          userName: matchedUser.name,
          planDate,
          note: rawNote || null,
        });
      }
    });

    const candidates = Array.from(candidateMap.values()).sort((a, b) =>
      a.planDate === b.planDate
        ? a.userName.localeCompare(b.userName)
        : a.planDate.localeCompare(b.planDate)
    );

    if (candidates.length === 0 && rowErrors.length === 0) {
      return NextResponse.json(
        {
          error:
            "Tidak ada baris dengan kolom tanggal yang terisi di file Excel ini.",
        },
        { status: 400 }
      );
    }

    const uniqueUserIds = Array.from(new Set(candidates.map((c) => c.userId)));
    const uniqueDates = Array.from(new Set(candidates.map((c) => c.planDate)));

    const [existingLhps, existingPlans] =
      uniqueUserIds.length > 0 && uniqueDates.length > 0
        ? await Promise.all([
            db
              .select({
                userId: lhps.userId,
                taskDate: lhps.taskDate,
                teamCode: teams.code,
              })
              .from(lhps)
              .innerJoin(teams, eq(lhps.teamId, teams.id))
              .where(
                and(
                  inArray(lhps.userId, uniqueUserIds),
                  inArray(lhps.taskDate, uniqueDates)
                )
              ),
            db
              .select({
                id: calendarPlans.id,
                userId: calendarPlans.userId,
                planDate: calendarPlans.planDate,
                teamId: calendarPlans.teamId,
                teamCode: teams.code,
              })
              .from(calendarPlans)
              .innerJoin(teams, eq(calendarPlans.teamId, teams.id))
              .where(
                and(
                  inArray(calendarPlans.userId, uniqueUserIds),
                  inArray(calendarPlans.planDate, uniqueDates)
                )
              ),
          ])
        : [[], []];

    const lhpMap = new Map(
      existingLhps.map((l) => [`${l.userId}|${l.taskDate}`, l])
    );
    const planMap = new Map(
      existingPlans.map((p) => [`${p.userId}|${p.planDate}`, p])
    );

    const items: ParsedPlanItem[] = candidates.map((c) => {
      const key = `${c.userId}|${c.planDate}`;
      const existingLhp = lhpMap.get(key);
      if (existingLhp) {
        return {
          ...c,
          status: "CONFLICT_LHP",
          reason: `Sudah ada LHP (${existingLhp.teamCode})`,
        };
      }

      const existingPlan = planMap.get(key);
      if (existingPlan) {
        if (existingPlan.teamId !== teamId) {
          return {
            ...c,
            status: "CONFLICT_OTHER_TEAM",
            reason: `Sudah ditandai tim lain (${existingPlan.teamCode})`,
          };
        }
        return {
          ...c,
          status: "UPDATE_SAME_TEAM",
          reason: "Memperbarui tanda rencana tim ini",
          existingPlanId: existingPlan.id,
        };
      }

      return {
        ...c,
        status: "READY",
      };
    });

    const summary = {
      totalParsed: items.length,
      ready: items.filter((i) => i.status === "READY").length,
      updateSameTeam: items.filter((i) => i.status === "UPDATE_SAME_TEAM").length,
      conflictLhp: items.filter((i) => i.status === "CONFLICT_LHP").length,
      conflictOtherTeam: items.filter(
        (i) => i.status === "CONFLICT_OTHER_TEAM"
      ).length,
      invalidRows: rowErrors.length,
    };

    if (mode !== "commit") {
      return NextResponse.json({
        mode: "preview",
        team: { id: targetTeam.id, code: targetTeam.code, name: targetTeam.name },
        month: monthParam,
        summary,
        items,
        errors: rowErrors,
      });
    }

    // Mode COMMIT: simpan semua READY + UPDATE_SAME_TEAM dalam 1 transaksi DB
    const toInsert = items.filter((i) => i.status === "READY");
    const toUpdate = items.filter(
      (i) => i.status === "UPDATE_SAME_TEAM" && i.existingPlanId
    );

    await db.transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.insert(calendarPlans).values(
          toInsert.map((i) => ({
            userId: i.userId,
            teamId,
            planDate: i.planDate,
            note: i.note,
            createdById: currentUser.id,
          }))
        );
      }

      for (const item of toUpdate) {
        if (!item.existingPlanId) continue;
        await tx
          .update(calendarPlans)
          .set({
            note: item.note,
            createdById: currentUser.id,
            updatedAt: new Date(),
          })
          .where(eq(calendarPlans.id, item.existingPlanId));
      }
    });

    return NextResponse.json({
      mode: "commit",
      team: { id: targetTeam.id, code: targetTeam.code, name: targetTeam.name },
      summary,
      savedCount: toInsert.length,
      updatedCount: toUpdate.length,
      skippedCount: summary.conflictLhp + summary.conflictOtherTeam,
      errors: rowErrors,
    });
  } catch (err) {
    console.error("Import calendar plans error:", err);
    return NextResponse.json(
      { error: "Gagal membaca atau mengimpor file Excel jadwal" },
      { status: 500 }
    );
  }
}
