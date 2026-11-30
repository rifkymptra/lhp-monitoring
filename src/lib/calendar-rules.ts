import { and, eq, gte, lte, ne } from "drizzle-orm";
import { db } from "@/db";
import { calendarBlocks, lhps, teamMembers, teams } from "@/db/schema";

export interface DateValidationResult {
  allowed: boolean;
  reason?: string;
  conflictType?: "EXISTING_LHP" | "FULL_BLOCK" | "TEAM_ONLY_BLOCK";
  existingLhpId?: string;
  allowedTeamId?: string;
  allowedTeamName?: string;
}

/**
 * Validasi aturan:
 * 1. 1 Pegawai maksimal 1 LHP per tanggal (taskDate)
 * 2. Cek apakah ada blokir kalender (GLOBAL, TEAM, atau USER) yang aktif pada tanggal tsb
 */
export async function validateLhpDateForUser(params: {
  userId: string;
  taskDate: string; // YYYY-MM-DD
  teamId?: string;
  excludeLhpId?: string;
}): Promise<DateValidationResult> {
  const { userId, taskDate, teamId, excludeLhpId } = params;

  // 1. Cek bentrok LHP milik pegawai di tanggal yang sama
  const existingConditions = [
    eq(lhps.userId, userId),
    eq(lhps.taskDate, taskDate),
  ];
  if (excludeLhpId) {
    existingConditions.push(ne(lhps.id, excludeLhpId));
  }

  const [existing] = await db
    .select({
      id: lhps.id,
      destination: lhps.destination,
      teamName: teams.name,
    })
    .from(lhps)
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .where(and(...existingConditions))
    .limit(1);

  if (existing) {
    return {
      allowed: false,
      conflictType: "EXISTING_LHP",
      existingLhpId: existing.id,
      reason: `Tanggal ${taskDate} sudah memiliki LHP (${existing.teamName} - ${existing.destination}). Dalam 1 hari hanya diperbolehkan 1 LHP.`,
    };
  }

  // 2. Ambil daftar tim pegawai untuk memeriksa blokir berscope TEAM
  const memberships = await db
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(eq(teamMembers.userId, userId));
  const userTeamIds = new Set(memberships.map((m) => m.teamId));

  // 3. Ambil semua blokir kalender yang mencakup taskDate
  const blocks = await db
    .select({
      id: calendarBlocks.id,
      title: calendarBlocks.title,
      reason: calendarBlocks.reason,
      scope: calendarBlocks.scope,
      blockType: calendarBlocks.blockType,
      teamId: calendarBlocks.teamId,
      targetUserId: calendarBlocks.targetUserId,
      teamName: teams.name,
    })
    .from(calendarBlocks)
    .leftJoin(teams, eq(calendarBlocks.teamId, teams.id))
    .where(
      and(
        lte(calendarBlocks.startDate, taskDate),
        gte(calendarBlocks.endDate, taskDate)
      )
    );

  // Filter blokir yang berlaku untuk user ini
  const applicableBlocks = blocks.filter((b) => {
    if (b.scope === "GLOBAL") return true;
    if (b.scope === "USER" && b.targetUserId === userId) return true;
    if (b.scope === "TEAM" && b.teamId && userTeamIds.has(b.teamId)) return true;
    return false;
  });

  // Prioritaskan FULL_BLOCK
  const fullBlock = applicableBlocks.find((b) => b.blockType === "FULL_BLOCK");
  if (fullBlock) {
    return {
      allowed: false,
      conflictType: "FULL_BLOCK",
      reason: `Tanggal ${taskDate} dikunci oleh Admin: "${fullBlock.title}"${fullBlock.reason ? ` (${fullBlock.reason})` : ""}.`,
    };
  }

  // Cek TEAM_ONLY block
  const teamOnlyBlocks = applicableBlocks.filter(
    (b) => b.blockType === "TEAM_ONLY" && b.teamId
  );
  if (teamOnlyBlocks.length > 0 && teamId) {
    const matched = teamOnlyBlocks.some((b) => b.teamId === teamId);
    if (!matched) {
      const names = teamOnlyBlocks
        .map((b) => b.teamName || "Tim Khusus")
        .join(", ");
      return {
        allowed: false,
        conflictType: "TEAM_ONLY_BLOCK",
        allowedTeamId: teamOnlyBlocks[0].teamId || undefined,
        allowedTeamName: names,
        reason: `Tanggal ${taskDate} dikhususkan oleh Admin hanya untuk kegiatan: ${names} (${teamOnlyBlocks[0].title}).`,
      };
    }
  }

  return { allowed: true };
}

/**
 * Evaluasi status GPS foto dibandingkan dengan Tanggal Tugas LHP
 */
export function evaluateGpsStatus(params: {
  latitude: number | null | undefined;
  longitude: number | null | undefined;
  capturedAt: Date | string | null | undefined;
  taskDate: string; // YYYY-MM-DD
}): "VERIFIED" | "DATE_MISMATCH" | "NO_GPS" {
  const { latitude, longitude, capturedAt, taskDate } = params;

  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    Number.isNaN(latitude) ||
    Number.isNaN(longitude)
  ) {
    return "NO_GPS";
  }

  if (capturedAt) {
    const dt = typeof capturedAt === "string" ? new Date(capturedAt) : capturedAt;
    if (!Number.isNaN(dt.getTime())) {
      // Konversi ke tanggal WIB (UTC+7) agar tidak meleset tengah malam
      const wibMs = dt.getTime() + 7 * 60 * 60 * 1000;
      const wibDateStr = new Date(wibMs).toISOString().slice(0, 10);
      if (wibDateStr !== taskDate) {
        return "DATE_MISMATCH";
      }
    }
  }

  return "VERIFIED";
}
