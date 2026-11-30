import { NextResponse } from "next/server";
import { and, eq, gte, lte } from "drizzle-orm";
import { db } from "@/db";
import { calendarBlocks, lhps, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

/**
 * GET /api/calendar?month=YYYY-MM
 * Mengembalikan daftar LHP milik user + semua blokir kalender yang berlaku pada bulan tersebut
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

  const userLhps = await db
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
    );

  const allBlocks = await db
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
    );

  const userTeamIds = new Set(currentUser.teams.map((t) => t.teamId));
  const applicableBlocks = allBlocks.filter((b) => {
    if (b.scope === "GLOBAL") return true;
    if (b.scope === "USER" && b.targetUserId === currentUser.id) return true;
    if (b.scope === "TEAM" && b.teamId && userTeamIds.has(b.teamId)) return true;
    return false;
  });

  return NextResponse.json({
    month,
    lhps: userLhps,
    blocks: applicableBlocks,
  });
}
