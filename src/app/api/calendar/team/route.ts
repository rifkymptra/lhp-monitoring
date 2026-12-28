import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  calendarBlocks,
  calendarPlans,
  lhpPhotos,
  lhps,
  teamAllocations,
  teamAllocationUsers,
  teamMembers,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/**
 * GET /api/calendar/team?month=YYYY-MM&teamId=...
 * Khusus Admin, Pimpinan (melihat semua tim), dan Ketua Tim (tim yang diketuainya).
 * Mengembalikan LHP, penanda rencana tanggal, alokasi rentang + progres per anggota,
 * agenda Admin, dan daftar anggota tim dalam 1 request terpadu.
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
    ? await db
        .select()
        .from(teams)
        .where(eq(teams.isActive, true))
        .orderBy(asc(teams.name))
    : await db
        .select()
        .from(teams)
        .where(
          and(
            eq(teams.isActive, true),
            inArray(teams.id, currentUser.ledTeamIds)
          )
        )
        .orderBy(asc(teams.name));

  const allowedTeamIds = visibleTeams.map((t) => t.id);
  if (allowedTeamIds.length === 0) {
    return NextResponse.json({
      month,
      teams: [],
      lhps: [],
      plans: [],
      allocations: [],
      blocks: [],
      teamMembersByTeam: {},
    });
  }

  const targetTeamIds =
    teamIdFilter && allowedTeamIds.includes(teamIdFilter)
      ? [teamIdFilter]
      : allowedTeamIds;

  const [teamLhps, allBlocks, rawPlans, rawAllocations, memberRows] =
    await Promise.all([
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
      db
        .select({
          id: calendarPlans.id,
          userId: calendarPlans.userId,
          userName: users.name,
          username: users.username,
          teamId: calendarPlans.teamId,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
          planDate: calendarPlans.planDate,
          note: calendarPlans.note,
          allocationId: calendarPlans.allocationId,
          createdById: calendarPlans.createdById,
        })
        .from(calendarPlans)
        .innerJoin(users, eq(calendarPlans.userId, users.id))
        .innerJoin(teams, eq(calendarPlans.teamId, teams.id))
        .where(
          and(
            inArray(calendarPlans.teamId, targetTeamIds),
            gte(calendarPlans.planDate, firstDay),
            lte(calendarPlans.planDate, lastDay)
          )
        )
        .orderBy(asc(calendarPlans.planDate), asc(users.name)),
      db
        .select({
          id: teamAllocations.id,
          teamId: teamAllocations.teamId,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
          title: teamAllocations.title,
          startDate: teamAllocations.startDate,
          endDate: teamAllocations.endDate,
          targetCount: teamAllocations.targetCount,
          note: teamAllocations.note,
          applyToAllMembers: teamAllocations.applyToAllMembers,
        })
        .from(teamAllocations)
        .innerJoin(teams, eq(teamAllocations.teamId, teams.id))
        .where(
          and(
            inArray(teamAllocations.teamId, targetTeamIds),
            lte(teamAllocations.startDate, lastDay),
            gte(teamAllocations.endDate, firstDay)
          )
        )
        .orderBy(asc(teamAllocations.startDate), asc(teams.name)),
      db
        .select({
          teamId: teamMembers.teamId,
          userId: users.id,
          name: users.name,
          username: users.username,
          teamRole: teamMembers.teamRole,
        })
        .from(teamMembers)
        .innerJoin(users, eq(teamMembers.userId, users.id))
        .where(
          and(
            inArray(teamMembers.teamId, allowedTeamIds),
            eq(users.isActive, true)
          )
        )
        .orderBy(asc(users.name)),
    ]);

  const lhpIds = teamLhps.map((l) => l.id);
  const allocIds = rawAllocations.map((a) => a.id);

  const [photos, allocUserRows] = await Promise.all([
    lhpIds.length > 0
      ? db
          .select({
            lhpId: lhpPhotos.lhpId,
            gpsStatus: lhpPhotos.gpsStatus,
          })
          .from(lhpPhotos)
          .where(inArray(lhpPhotos.lhpId, lhpIds))
      : Promise.resolve([]),
    allocIds.length > 0
      ? db
          .select({
            allocationId: teamAllocationUsers.allocationId,
            userId: users.id,
            name: users.name,
          })
          .from(teamAllocationUsers)
          .innerJoin(users, eq(teamAllocationUsers.userId, users.id))
          .where(inArray(teamAllocationUsers.allocationId, allocIds))
      : Promise.resolve([]),
  ]);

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

  // Kelompokkan anggota per tim (untuk dropdown assign & hitung progres alokasi)
  const teamMembersByTeam: Record<
    string,
    Array<{ userId: string; name: string; username: string; teamRole: string }>
  > = {};
  for (const row of memberRows) {
    if (!teamMembersByTeam[row.teamId]) teamMembersByTeam[row.teamId] = [];
    teamMembersByTeam[row.teamId].push({
      userId: row.userId,
      name: row.name,
      username: row.username,
      teamRole: row.teamRole,
    });
  }

  const allocUsersMap = new Map<string, Array<{ userId: string; name: string }>>();
  for (const r of allocUserRows) {
    const arr = allocUsersMap.get(r.allocationId) || [];
    arr.push({ userId: r.userId, name: r.name });
    allocUsersMap.set(r.allocationId, arr);
  }

  // Hitung progres per alokasi (tarik rentang terluas bila lintas bulan)
  let spanStart = firstDay;
  let spanEnd = lastDay;
  for (const a of rawAllocations) {
    if (a.startDate < spanStart) spanStart = a.startDate;
    if (a.endDate > spanEnd) spanEnd = a.endDate;
  }

  let spanLhps = teamLhps.map((l) => ({
    userId: l.userId,
    teamId: l.teamId,
    taskDate: l.taskDate,
  }));
  let spanPlans = rawPlans.map((p) => ({
    userId: p.userId,
    teamId: p.teamId,
    planDate: p.planDate,
  }));

  if (rawAllocations.length > 0 && (spanStart < firstDay || spanEnd > lastDay)) {
    const [extraLhps, extraPlans] = await Promise.all([
      db
        .select({
          userId: lhps.userId,
          teamId: lhps.teamId,
          taskDate: lhps.taskDate,
        })
        .from(lhps)
        .where(
          and(
            inArray(lhps.teamId, targetTeamIds),
            gte(lhps.taskDate, spanStart),
            lte(lhps.taskDate, spanEnd)
          )
        ),
      db
        .select({
          userId: calendarPlans.userId,
          teamId: calendarPlans.teamId,
          planDate: calendarPlans.planDate,
        })
        .from(calendarPlans)
        .where(
          and(
            inArray(calendarPlans.teamId, targetTeamIds),
            gte(calendarPlans.planDate, spanStart),
            lte(calendarPlans.planDate, spanEnd)
          )
        ),
    ]);
    spanLhps = extraLhps;
    spanPlans = extraPlans;
  }

  const lhpKeySet = new Set(spanLhps.map((l) => `${l.userId}|${l.taskDate}`));
  const monthLhpKeySet = new Set(teamLhps.map((l) => `${l.userId}|${l.taskDate}`));

  const enrichedAllocations = rawAllocations.map((a) => {
    const targetPeople = a.applyToAllMembers
      ? (teamMembersByTeam[a.teamId] || []).map((m) => ({
          userId: m.userId,
          name: m.name,
        }))
      : allocUsersMap.get(a.id) || [];

    const memberProgress = targetPeople.map((person) => {
      const completedDates = spanLhps
        .filter(
          (l) =>
            l.userId === person.userId &&
            l.teamId === a.teamId &&
            l.taskDate >= a.startDate &&
            l.taskDate <= a.endDate
        )
        .map((l) => l.taskDate)
        .sort();

      const plannedDates = spanPlans
        .filter(
          (p) =>
            p.userId === person.userId &&
            p.teamId === a.teamId &&
            p.planDate >= a.startDate &&
            p.planDate <= a.endDate &&
            !lhpKeySet.has(`${p.userId}|${p.planDate}`)
        )
        .map((p) => p.planDate)
        .sort();

      const completedCount = completedDates.length;
      const plannedCount = plannedDates.length;
      const remainingCount = Math.max(
        0,
        a.targetCount - completedCount - plannedCount
      );

      return {
        userId: person.userId,
        name: person.name,
        completedCount,
        plannedCount,
        remainingCount,
        completedDates,
        plannedDates,
      };
    });

    const completedMembers = memberProgress.filter(
      (m) => m.completedCount >= a.targetCount
    ).length;
    const scheduledMembers = memberProgress.filter(
      (m) =>
        m.completedCount < a.targetCount &&
        m.completedCount + m.plannedCount >= a.targetCount
    ).length;
    const pendingMembers = Math.max(
      0,
      memberProgress.length - completedMembers - scheduledMembers
    );

    const canManage =
      currentUser.role === "ADMIN" ||
      currentUser.ledTeamIds.includes(a.teamId);

    return {
      ...a,
      canManage,
      totalMembers: memberProgress.length,
      completedMembers,
      scheduledMembers,
      pendingMembers,
      members: memberProgress,
    };
  });

  const cleanPlans = rawPlans
    .filter((p) => !monthLhpKeySet.has(`${p.userId}|${p.planDate}`))
    .map((p) => ({
      ...p,
      isAssignedByLeader: Boolean(p.createdById && p.createdById !== p.userId),
      canManage:
        currentUser.role === "ADMIN" ||
        currentUser.ledTeamIds.includes(p.teamId),
    }));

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
      canManage:
        currentUser.role === "ADMIN" || currentUser.ledTeamIds.includes(t.id),
    })),
    lhps: enrichedLhps,
    plans: cleanPlans,
    allocations: enrichedAllocations,
    blocks: visibleBlocks,
    teamMembersByTeam,
  });
}
