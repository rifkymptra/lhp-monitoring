import { NextResponse } from "next/server";
import { and, desc, eq, gte, ilike, inArray, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calendarPlans, lhpPhotos, lhps, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { validateLhpDateForUser } from "@/lib/calendar-rules";
import { isValidUuid } from "@/lib/security";

const createLhpSchema = z.object({
  teamId: z.string().uuid("Pilih tim/kegiatan"),
  taskDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tugas tidak valid"),
  destination: z.string().trim().min(2, "Tujuan wajib diisi").max(255),
  perihal: z.string().trim().min(3, "Perihal wajib diisi"),
  reportContent: z.string().default(""),
  formData: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.enum(["DRAFT", "FINAL"]).default("DRAFT"),
});

/**
 * GET /api/lhps?page=1&pageSize=10&status=ALL|DRAFT|FINAL&teamId=...&month=YYYY-MM&search=...
 * Mendukung server-side pagination, filter, pencarian, plus ringkasan KPI keseluruhan milik user.
 */
export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);

  // Fast-path khusus Beranda: 1 query SQL ringan tanpa fetch foto/pagination
  if (searchParams.get("summaryOnly") === "1") {
    const counts = await db
      .select({
        status: lhps.status,
        count: sql<number>`count(*)::int`,
      })
      .from(lhps)
      .where(eq(lhps.userId, currentUser.id))
      .groupBy(lhps.status);

    let finalCount = 0;
    let draftCount = 0;
    for (const c of counts) {
      if (c.status === "FINAL") finalCount = c.count;
      else if (c.status === "DRAFT") draftCount = c.count;
    }
    return NextResponse.json({
      summary: {
        total: finalCount + draftCount,
        final: finalCount,
        draft: draftCount,
      },
    });
  }

  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const pageSize = Math.min(
    50,
    Math.max(1, Number(searchParams.get("pageSize")) || 10)
  );
  const statusFilter = (searchParams.get("status") || "ALL").toUpperCase();
  const teamIdFilter = searchParams.get("teamId") || "";
  const monthFilter = searchParams.get("month") || "";
  const search = (searchParams.get("search") || "").trim();

  // Bangun kondisi filter terlebih dahulu agar seluruh query independen bisa jalan PARALEL
  const conditions = [eq(lhps.userId, currentUser.id)];

  if (statusFilter === "DRAFT" || statusFilter === "FINAL") {
    conditions.push(eq(lhps.status, statusFilter));
  }

  if (teamIdFilter && isValidUuid(teamIdFilter)) {
    conditions.push(eq(lhps.teamId, teamIdFilter));
  }

  if (monthFilter && /^\d{4}-\d{2}$/.test(monthFilter)) {
    const [y, m] = monthFilter.split("-").map(Number);
    const firstDay = `${y}-${String(m).padStart(2, "0")}-01`;
    const lastDayNum = new Date(y, m, 0).getDate();
    const lastDay = `${y}-${String(m).padStart(2, "0")}-${String(lastDayNum).padStart(2, "0")}`;
    conditions.push(gte(lhps.taskDate, firstDay), lte(lhps.taskDate, lastDay));
  }

  if (search) {
    const pattern = `%${search}%`;
    const searchCond = or(
      ilike(lhps.destination, pattern),
      ilike(lhps.perihal, pattern),
      ilike(teams.name, pattern),
      ilike(teams.code, pattern)
    );
    if (searchCond) conditions.push(searchCond);
  }

  const whereClause = and(...conditions);
  const requestedOffset = (page - 1) * pageSize;

  // Batch 1 (PARALEL): ringkasan user + total filter + daftar ID filter + baris halaman saat ini
  const [allUserLhps, countRows, filteredIdRows, initialRows] =
    await Promise.all([
      db
        .select({
          id: lhps.id,
          status: lhps.status,
          teamId: lhps.teamId,
          teamCode: teams.code,
          teamName: teams.name,
        })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(eq(lhps.userId, currentUser.id)),
      db
        .select({ count: sql<number>`count(*)::int` })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(whereClause),
      db
        .select({ id: lhps.id })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(whereClause)
        .orderBy(lhps.taskDate, lhps.createdAt)
        .limit(25),
      db
        .select({
          id: lhps.id,
          teamId: lhps.teamId,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
          teamFormType: teams.formType,
          taskDate: lhps.taskDate,
          destination: lhps.destination,
          perihal: lhps.perihal,
          reportContent: lhps.reportContent,
          formData: lhps.formData,
          status: lhps.status,
          createdAt: lhps.createdAt,
          updatedAt: lhps.updatedAt,
        })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(whereClause)
        .orderBy(desc(lhps.taskDate), desc(lhps.createdAt))
        .limit(pageSize)
        .offset(requestedOffset),
    ]);

  const totalFiltered = countRows[0]?.count ?? 0;
  const filteredIds = filteredIdRows.map((r) => r.id);
  const totalPages = Math.max(1, Math.ceil(totalFiltered / pageSize));
  const safePage = Math.min(page, totalPages);

  // Jika user meminta halaman melebihi totalPages (mis. setelah menghapus item terakhir), ambil halaman valid
  const rows =
    safePage === page
      ? initialRows
      : await db
          .select({
            id: lhps.id,
            teamId: lhps.teamId,
            teamCode: teams.code,
            teamName: teams.name,
            teamColor: teams.color,
            teamFormType: teams.formType,
            taskDate: lhps.taskDate,
            destination: lhps.destination,
            perihal: lhps.perihal,
            reportContent: lhps.reportContent,
            formData: lhps.formData,
            status: lhps.status,
            createdAt: lhps.createdAt,
            updatedAt: lhps.updatedAt,
          })
          .from(lhps)
          .innerJoin(teams, eq(lhps.teamId, teams.id))
          .where(whereClause)
          .orderBy(desc(lhps.taskDate), desc(lhps.createdAt))
          .limit(pageSize)
          .offset((safePage - 1) * pageSize);

  const allIds = allUserLhps.map((r) => r.id);
  const lhpIds = rows.map((r) => r.id);

  // Batch 2 (PARALEL): status GPS terverifikasi + foto halaman saat ini
  const [verifiedPhotos, photos] = await Promise.all([
    allIds.length > 0
      ? db
          .select({ lhpId: lhpPhotos.lhpId })
          .from(lhpPhotos)
          .where(
            and(
              inArray(lhpPhotos.lhpId, allIds),
              eq(lhpPhotos.gpsStatus, "VERIFIED")
            )
          )
      : Promise.resolve([]),
    lhpIds.length > 0
      ? db
          .select()
          .from(lhpPhotos)
          .where(inArray(lhpPhotos.lhpId, lhpIds))
      : Promise.resolve([]),
  ]);

  const verifiedLhpIds = new Set(verifiedPhotos.map((p) => p.lhpId));

  const summary = {
    total: allUserLhps.length,
    final: allUserLhps.filter((l) => l.status === "FINAL").length,
    draft: allUserLhps.filter((l) => l.status === "DRAFT").length,
    verified: allUserLhps.filter((l) => verifiedLhpIds.has(l.id)).length,
  };

  // Daftar tim unik yang pernah digunakan user (untuk dropdown filter Rekap)
  const usedTeamsMap = new Map<
    string,
    { id: string; code: string; name: string }
  >();
  for (const r of allUserLhps) {
    if (!usedTeamsMap.has(r.teamId)) {
      usedTeamsMap.set(r.teamId, {
        id: r.teamId,
        code: r.teamCode,
        name: r.teamName,
      });
    }
  }

  const photosByLhp = new Map<string, typeof photos>();
  for (const p of photos) {
    const arr = photosByLhp.get(p.lhpId) || [];
    arr.push(p);
    photosByLhp.set(p.lhpId, arr);
  }

  return NextResponse.json({
    lhps: rows.map((r) => ({
      ...r,
      photos: (photosByLhp.get(r.id) || []).sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
    })),
    summary,
    teams: Array.from(usedTeamsMap.values()),
    filteredIds,
    pagination: {
      page: safePage,
      pageSize,
      totalItems: totalFiltered,
      totalPages,
    },
  });
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createLhpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Pastikan tim ada & aktif, serta pegawai berhak membuat LHP pada tim tsb
    const [targetTeam] = await db
      .select({ id: teams.id, isActive: teams.isActive })
      .from(teams)
      .where(eq(teams.id, d.teamId))
      .limit(1);

    if (!targetTeam || !targetTeam.isActive) {
      return NextResponse.json(
        { error: "Tim/kegiatan tidak ditemukan atau sudah dinonaktifkan" },
        { status: 400 }
      );
    }

    if (
      currentUser.role !== "ADMIN" &&
      currentUser.teams.length > 0 &&
      !currentUser.teams.some((t) => t.teamId === d.teamId)
    ) {
      return NextResponse.json(
        { error: "Anda tidak terdaftar pada tim/kegiatan tersebut" },
        { status: 403 }
      );
    }

    // Pastikan aturan 1 hari = 1 LHP
    const check = await validateLhpDateForUser({
      userId: currentUser.id,
      taskDate: d.taskDate,
      teamId: d.teamId,
    });

    if (!check.allowed) {
      return NextResponse.json(
        {
          error: check.reason,
          conflictType: check.conflictType,
          existingLhpId: check.existingLhpId,
        },
        { status: 409 }
      );
    }

    const created = await db.transaction(async (tx) => {
      const [inserted] = await tx
        .insert(lhps)
        .values({
          userId: currentUser.id,
          teamId: d.teamId,
          taskDate: d.taskDate,
          destination: d.destination,
          perihal: d.perihal,
          reportContent: d.reportContent,
          formData: d.formData ?? null,
          status: d.status,
        })
        .returning();

      // Otomatis bersihkan tanda rencana pada tanggal yang sama karena sudah menjadi LHP nyata
      await tx
        .delete(calendarPlans)
        .where(
          and(
            eq(calendarPlans.userId, currentUser.id),
            eq(calendarPlans.planDate, d.taskDate)
          )
        );

      return inserted;
    });

    return NextResponse.json({ lhp: created }, { status: 201 });
  } catch (err: unknown) {
    console.error("Create LHP error:", err);
    const pgCode =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    if (pgCode === "23505") {
      return NextResponse.json(
        {
          error:
            "Anda sudah memiliki LHP pada tanggal tersebut. 1 hari hanya diperbolehkan 1 LHP.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Gagal menyimpan LHP" }, { status: 500 });
  }
}
