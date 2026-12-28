import { NextResponse } from "next/server";
import { and, asc, eq, gte, inArray, lte } from "drizzle-orm";
import { db } from "@/db";
import {
  calendarBlocks,
  calendarBlockUsers,
  calendarPlans,
  lhps,
  teamAllocations,
  teamAllocationUsers,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/**
 * GET /api/calendar?month=YYYY-MM
 * Mengembalikan daftar LHP milik user, penanda tanggal rencana, alokasi rentang kegiatan,
 * peringatan kalender Admin, dan daftar tim aktif yang bisa dipilih pegawai dalam 1 request paralel.
 */
export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const monthParam = searchParams.get("month");
  const now = new Date();
  const defaultMonth = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}`;
  const month =
    monthParam && /^\d{4}-\d{2}$/.test(monthParam) ? monthParam : defaultMonth;

  const [yearNum, monthNum] = month.split("-").map(Number);
  const firstDay = `${yearNum}-${String(monthNum).padStart(2, "0")}-01`;
  const lastDayDate = new Date(yearNum, monthNum, 0).getDate();
  const lastDay = `${yearNum}-${String(monthNum).padStart(2, "0")}-${String(lastDayDate).padStart(2, "0")}`;

  const userTeamIds = currentUser.teams.map((t) => t.teamId);

  const [userLhps, allBlocks, userPlans, rawAllocations, allActiveTeams] =
    await Promise.all([
      db
        .select({
          id: lhps.id,
          taskDate: lhps.taskDate,
          destination: lhps.destination,
          perihal: lhps.perihal,
          status: lhps.status,
          teamId: lhps.teamId,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
        })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(
          and(
            eq(lhps.userId, currentUser.id),
            gte(lhps.taskDate, firstDay),
            lte(lhps.taskDate, lastDay)
          )
        ),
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
          targetUserId: calendarBlocks.targetUserId,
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
          planDate: calendarPlans.planDate,
          teamId: calendarPlans.teamId,
          note: calendarPlans.note,
          allocationId: calendarPlans.allocationId,
          createdById: calendarPlans.createdById,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
          assignedByName: users.name,
        })
        .from(calendarPlans)
        .innerJoin(teams, eq(calendarPlans.teamId, teams.id))
        .leftJoin(users, eq(calendarPlans.createdById, users.id))
        .where(
          and(
            eq(calendarPlans.userId, currentUser.id),
            gte(calendarPlans.planDate, firstDay),
            lte(calendarPlans.planDate, lastDay)
          )
        )
        .orderBy(asc(calendarPlans.planDate)),
      db
        .select({
          id: teamAllocations.id,
          teamId: teamAllocations.teamId,
          title: teamAllocations.title,
          startDate: teamAllocations.startDate,
          endDate: teamAllocations.endDate,
          targetCount: teamAllocations.targetCount,
          note: teamAllocations.note,
          applyToAllMembers: teamAllocations.applyToAllMembers,
          teamCode: teams.code,
          teamName: teams.name,
          teamColor: teams.color,
        })
        .from(teamAllocations)
        .innerJoin(teams, eq(teamAllocations.teamId, teams.id))
        .where(
          and(
            lte(teamAllocations.startDate, lastDay),
            gte(teamAllocations.endDate, firstDay)
          )
        )
        .orderBy(asc(teamAllocations.startDate), asc(teams.name)),
      db
        .select({
          id: teams.id,
          code: teams.code,
          name: teams.name,
          color: teams.color,
        })
        .from(teams)
        .where(eq(teams.isActive, true))
        .orderBy(asc(teams.name)),
    ]);

  const blockIds = allBlocks.map((b) => b.id);
  const allocationIds = rawAllocations.map((a) => a.id);

  const [blockUserRows, allocUserRows] = await Promise.all([
    blockIds.length > 0
      ? db
          .select({
            blockId: calendarBlockUsers.blockId,
            userId: calendarBlockUsers.userId,
          })
          .from(calendarBlockUsers)
          .where(inArray(calendarBlockUsers.blockId, blockIds))
      : Promise.resolve([]),
    allocationIds.length > 0
      ? db
          .select({
            allocationId: teamAllocationUsers.allocationId,
            userId: teamAllocationUsers.userId,
          })
          .from(teamAllocationUsers)
          .where(inArray(teamAllocationUsers.allocationId, allocationIds))
      : Promise.resolve([]),
  ]);

  const targetUsersByBlock = new Map<string, Set<string>>();
  for (const row of blockUserRows) {
    const set = targetUsersByBlock.get(row.blockId) || new Set<string>();
    set.add(row.userId);
    targetUsersByBlock.set(row.blockId, set);
  }

  const targetUsersByAlloc = new Map<string, Set<string>>();
  for (const row of allocUserRows) {
    const set = targetUsersByAlloc.get(row.allocationId) || new Set<string>();
    set.add(row.userId);
    targetUsersByAlloc.set(row.allocationId, set);
  }

  const userTeamIdSet = new Set(userTeamIds);
  const applicableBlocks = allBlocks.filter((b) => {
    if (b.scope === "GLOBAL") return true;
    if (b.scope === "USER") {
      const multiSet = targetUsersByBlock.get(b.id);
      if (multiSet && multiSet.has(currentUser.id)) return true;
      if (b.targetUserId === currentUser.id) return true;
      return false;
    }
    if (b.scope === "TEAM" && b.teamId && userTeamIdSet.has(b.teamId)) return true;
    return false;
  });

  const applicableAllocations = rawAllocations.filter((a) => {
    if (a.applyToAllMembers) {
      return userTeamIdSet.has(a.teamId);
    }
    const assignedSet = targetUsersByAlloc.get(a.id);
    return Boolean(assignedSet && assignedSet.has(currentUser.id));
  });

  // Jika ada alokasi yang lintas bulan (mis. 28 Des - 3 Jan), tarik rentang terluas untuk hitung progres akurat
  let spanStart = firstDay;
  let spanEnd = lastDay;
  for (const a of applicableAllocations) {
    if (a.startDate < spanStart) spanStart = a.startDate;
    if (a.endDate > spanEnd) spanEnd = a.endDate;
  }

  let spanLhps = userLhps.map((l) => ({
    taskDate: l.taskDate,
    teamId: l.teamId,
    status: l.status,
  }));
  let spanPlans = userPlans.map((p) => ({
    planDate: p.planDate,
    teamId: p.teamId,
  }));

  if (applicableAllocations.length > 0 && (spanStart < firstDay || spanEnd > lastDay)) {
    const [extraLhps, extraPlans] = await Promise.all([
      db
        .select({
          taskDate: lhps.taskDate,
          teamId: lhps.teamId,
          status: lhps.status,
        })
        .from(lhps)
        .where(
          and(
            eq(lhps.userId, currentUser.id),
            gte(lhps.taskDate, spanStart),
            lte(lhps.taskDate, spanEnd)
          )
        ),
      db
        .select({
          planDate: calendarPlans.planDate,
          teamId: calendarPlans.teamId,
        })
        .from(calendarPlans)
        .where(
          and(
            eq(calendarPlans.userId, currentUser.id),
            gte(calendarPlans.planDate, spanStart),
            lte(calendarPlans.planDate, spanEnd)
          )
        ),
    ]);
    spanLhps = extraLhps;
    spanPlans = extraPlans;
  }

  const lhpDateSet = new Set(spanLhps.map((l) => l.taskDate));

  const enrichedAllocations = applicableAllocations.map((a) => {
    const completedDates = spanLhps
      .filter(
        (l) =>
          l.teamId === a.teamId &&
          l.taskDate >= a.startDate &&
          l.taskDate <= a.endDate
      )
      .map((l) => l.taskDate)
      .sort();

    const plannedDates = spanPlans
      .filter(
        (p) =>
          p.teamId === a.teamId &&
          p.planDate >= a.startDate &&
          p.planDate <= a.endDate &&
          !lhpDateSet.has(p.planDate)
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
      id: a.id,
      teamId: a.teamId,
      teamCode: a.teamCode,
      teamName: a.teamName,
      teamColor: a.teamColor,
      title: a.title,
      startDate: a.startDate,
      endDate: a.endDate,
      targetCount: a.targetCount,
      note: a.note,
      completedCount,
      plannedCount,
      remainingCount,
      completedDates,
      plannedDates,
    };
  });

  // Hilangkan plan yang tanggalnya sudah terisi LHP (safety net)
  const monthLhpDates = new Set(userLhps.map((l) => l.taskDate));
  const cleanPlans = userPlans
    .filter((p) => !monthLhpDates.has(p.planDate))
    .map((p) => ({
      id: p.id,
      planDate: p.planDate,
      teamId: p.teamId,
      teamCode: p.teamCode,
      teamName: p.teamName,
      teamColor: p.teamColor,
      note: p.note,
      allocationId: p.allocationId,
      assignedByName: p.assignedByName,
      isAssignedByLeader: Boolean(p.createdById && p.createdById !== currentUser.id),
    }));

  const availableTeams =
    currentUser.role !== "ADMIN" && userTeamIds.length > 0
      ? allActiveTeams.filter((t) => userTeamIdSet.has(t.id))
      : allActiveTeams;

  return NextResponse.json({
    month,
    lhps: userLhps,
    blocks: applicableBlocks,
    plans: cleanPlans,
    allocations: enrichedAllocations,
    availableTeams,
  });
}
