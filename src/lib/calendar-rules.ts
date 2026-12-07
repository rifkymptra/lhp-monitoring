import { and, eq, gte, inArray, lte, ne } from "drizzle-orm";
import { db } from "@/db";
import {
  calendarBlocks,
  calendarBlockUsers,
  lhps,
  teamMembers,
  teams,
} from "@/db/schema";

export interface CalendarWarningItem {
  id: string;
  title: string;
  reason: string | null;
  scope: "GLOBAL" | "TEAM" | "USER";
  blockType: "FULL_BLOCK" | "TEAM_ONLY";
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
  message: string;
}

export interface DateValidationResult {
  allowed: boolean;
  reason?: string;
  conflictType?: "EXISTING_LHP";
  existingLhpId?: string;
  warnings: CalendarWarningItem[];
}

/**
 * Validasi aturan tanggal:
 * 1. KERAS (blocking): 1 Pegawai maksimal 1 LHP per tanggal (taskDate)
 * 2. SOFT WARNING (tidak memblokir): Penandaan tanggal oleh Admin (Global / Per Tim / Per Pegawai)
 *    Pegawai tetap boleh membuat LHP, namun ditampilkan peringatan agar tahu ada agenda kantor/tim.
 */
export async function validateLhpDateForUser(params: {
  userId: string;
  taskDate: string; // YYYY-MM-DD
  teamId?: string;
  excludeLhpId?: string;
}): Promise<DateValidationResult> {
  const { userId, taskDate, teamId, excludeLhpId } = params;

  // 1. Cek bentrok LHP milik pegawai di tanggal yang sama (aturan keras 1 hari = 1 LHP)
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
      warnings: [],
    };
  }

  // 2. Ambil daftar tim pegawai untuk memeriksa penandaan berscope TEAM
  const memberships = await db
    .select({ teamId: teamMembers.teamId })
    .from(teamMembers)
    .where(eq(teamMembers.userId, userId));
  const userTeamIds = new Set(memberships.map((m) => m.teamId));

  // 3. Ambil semua penandaan kalender yang mencakup taskDate
  const blocks = await db
    .select({
      id: calendarBlocks.id,
      title: calendarBlocks.title,
      reason: calendarBlocks.reason,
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
        lte(calendarBlocks.startDate, taskDate),
        gte(calendarBlocks.endDate, taskDate)
      )
    );

  // Ambil daftar user target dari tabel relasi multi-user (calendar_block_users)
  const blockIds = blocks.map((b) => b.id);
  const blockUserRows =
    blockIds.length > 0
      ? await db
          .select({
            blockId: calendarBlockUsers.blockId,
            userId: calendarBlockUsers.userId,
          })
          .from(calendarBlockUsers)
          .where(inArray(calendarBlockUsers.blockId, blockIds))
      : [];

  const targetUsersByBlock = new Map<string, Set<string>>();
  for (const row of blockUserRows) {
    const set = targetUsersByBlock.get(row.blockId) || new Set<string>();
    set.add(row.userId);
    targetUsersByBlock.set(row.blockId, set);
  }

  // Filter penandaan yang berlaku untuk user ini
  const applicableBlocks = blocks.filter((b) => {
    if (b.scope === "GLOBAL") return true;
    if (b.scope === "USER") {
      const multiSet = targetUsersByBlock.get(b.id);
      if (multiSet && multiSet.has(userId)) return true;
      if (b.targetUserId === userId) return true;
      return false;
    }
    if (b.scope === "TEAM" && b.teamId && userTeamIds.has(b.teamId)) return true;
    return false;
  });

  const warnings: CalendarWarningItem[] = [];
  for (const b of applicableBlocks) {
    if (b.blockType === "TEAM_ONLY" && b.teamId) {
      if (teamId && teamId === b.teamId) {
        // Jika pegawai sudah memilih tim yang sesuai prioritas, cukup info ringan
        warnings.push({
          id: b.id,
          title: b.title,
          reason: b.reason,
          scope: b.scope,
          blockType: b.blockType,
          teamId: b.teamId,
          teamCode: b.teamCode,
          teamName: b.teamName,
          message: `Agenda terjadwal pada ${taskDate}: "${b.title}" (${b.teamName || "Tim"}).`,
        });
      } else {
        warnings.push({
          id: b.id,
          title: b.title,
          reason: b.reason,
          scope: b.scope,
          blockType: b.blockType,
          teamId: b.teamId,
          teamCode: b.teamCode,
          teamName: b.teamName,
          message: `Peringatan: Tanggal ${taskDate} ditandai untuk kegiatan ${b.teamName || "khusus"} ("${b.title}")${b.reason ? ` — ${b.reason}` : ""}. Anda tetap dapat membuat LHP jika mendapat penugasan khusus.`,
        });
      }
    } else {
      warnings.push({
        id: b.id,
        title: b.title,
        reason: b.reason,
        scope: b.scope,
        blockType: b.blockType,
        teamId: b.teamId,
        teamCode: b.teamCode,
        teamName: b.teamName,
        message: `Peringatan: Tanggal ${taskDate} ditandai Admin untuk "${b.title}"${b.reason ? ` (${b.reason})` : ""}. Anda tetap diperbolehkan membuat LHP jika mendapat penugasan lain.`,
      });
    }
  }

  return {
    allowed: true,
    warnings,
  };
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
    const dt =
      typeof capturedAt === "string" ? new Date(capturedAt) : capturedAt;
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
