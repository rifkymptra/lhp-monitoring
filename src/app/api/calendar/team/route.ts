import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import { calendarBlocks, lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/**
 * GET /api/calendar/team?month=YYYY-MM&teamId=...
 * Khusus Admin, Pimpinan (melihat semua tim), dan Ketua Tim (hanya tim yang diketuainya).
 * Mengembalikan seluruh LHP anggota pada bulan tsb + penandaan kalender Admin + daftar tim yang boleh dipantau.
 */
export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  if (!currentUser.canMonitor) {
    return NextResponse.json(
      { error: "Akses Kalender Tim khusus Ketua Tim, Pimpinan, dan Admin" },
      { status: 403 }
    );
  }

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month");
  const teamIdFilter = searchParams.get("teamId") || "";

  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const month =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : defaultMonth;

  const [yearNum, monthNum] = month.split("-").map(Number);
  const firstDay = `${yearNum}-${String(monthNum).padStart(2, "0")}-01`;
  const lastDayDate = new Date(yearNum, monthNum, 0).getDate();
  const lastDay = `${yearNum}-${String(monthNum).padStart(2, "0")}-${String(lastDayDate).padStart(2, "0")}`;

  const isGlobalViewer =
    currentUser.role === "ADMIN" || currentUser.role === "PIMPINAN";

  const visibleTeams = isGlobalViewer
    ? await db.select().from(teams).orderBy(asc(teams.name))
    : await db
        .select()
        .from(teams)
        .where(inArray(teams.id, currentUser.ledTeamIds))
        .orderBy(asc(teams.name));

  const allowedTeamIds = visibleTeams.map((t) => t.id);
  if (allowedTeamIds.length === 0) {
    return NextResponse.json({
      month,
      teams: [],
      lhps: [],
      blocks: [],
    });
  }

  const targetTeamIds =
    teamIdFilter && allowedTeamIds.includes(teamIdFilter)
      ? [teamIdFilter]
      : allowedTeamIds;

  const [teamLhps, allBlocks] = await Promise.all([
    db
      .select({
        id: lhps.id,
        userId: lhps.userId,
        userName: users.name,
        username: users.username,
        taskDate: lhps.taskDate,
        destination: lhps.destination,
        perihal: lhps.perihal,
        status: lhps.status,
        teamId: lhps.teamId,
        teamCode: teams.code,
        teamName: teams.name,
        teamColor: teams.color,
        teamFormType: teams.formType,
      })
      .from(lhps)
      .innerJoin(users, eq(lhps.userId, users.id))
      .innerJoin(teams, eq(lhps.teamId, teams.id))
      .where(
        and(
          inArray(lhps.teamId, targetTeamIds),
          gte(lhps.taskDate, firstDay),
          lte(lhps.taskDate, lastDay)
        )
      )
      .orderBy(asc(lhps.taskDate), asc(users.name)),
    db
      .select({
        id: calendarBlocks.id,
        title: calendarBlocks.title,
        reason: calendarBlocks.reason,
        startDate: calendarBlocks.startDate,
        endDate: calendarBlocks.endDate,
        scope: calendarBlocks.scope,
        blockType: calendarBlocks.blockType,
        teamId: calendarBlocks.teamId,
        teamCode: teams.code,
        teamName: teams.name,
      })
      .from(calendarBlocks)
      .leftJoin(teams, eq(calendarBlocks.teamId, teams.id))
      .where(
        and(
          lte(calendarBlocks.startDate, lastDay),
          gte(calendarBlocks.endDate, firstDay)
        )
      ),
  ]);

  const lhpIds = teamLhps.map((l) => l.id);
  const photos =
    lhpIds.length > 0
      ? await db
          .select({
            lhpId: lhpPhotos.lhpId,
            gpsStatus: lhpPhotos.gpsStatus,
          })
          .from(lhpPhotos)
          .where(inArray(lhpPhotos.lhpId, lhpIds))
      : [];

  const photosByLhp = new Map<string, Array<"VERIFIED" | "DATE_MISMATCH" | "NO_GPS">>();
  for (const p of photos) {
    const arr = photosByLhp.get(p.lhpId) || [];
    arr.push(p.gpsStatus);
    photosByLhp.set(p.lhpId, arr);
  }

  const enrichedLhps = teamLhps.map((l) => {
    const statuses = photosByLhp.get(l.id) || [];
    let gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS" = "NO_GPS";
    if (statuses.includes("VERIFIED")) gpsStatus = "VERIFIED";
    else if (statuses.includes("DATE_MISMATCH")) gpsStatus = "DATE_MISMATCH";

    return {
      ...l,
      gpsStatus,
      photoCount: statuses.length,
    };
  });

  const visibleBlocks = allBlocks.filter((b) => {
    if (b.scope === "GLOBAL") return true;
    if (b.scope === "TEAM" && b.teamId && targetTeamIds.includes(b.teamId)) {
      return true;
    }
    return isGlobalViewer;
  });

  return NextResponse.json({
    month,
    teams: visibleTeams.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      color: t.color,
    })),
    lhps: enrichedLhps,
    blocks: visibleBlocks,
  });
}
