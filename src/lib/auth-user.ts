import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, teamMembers, teams } from "@/db/schema";
import { verifySessionToken } from "@/lib/session";

export interface CurrentUser {
  id: string;
  username: string;
  name: string;
  nip: string | null;
  jabatan: string | null;
  role: "ADMIN" | "PIMPINAN" | "PEGAWAI";
  signatureUrl: string | null;
  isActive: boolean;
  teams: Array<{
    teamId: string;
    code: string;
    name: string;
    color: string;
    defaultPerihal: string;
    teamRole: "LEADER" | "MEMBER";
  }>;
  ledTeamIds: string[];
  canMonitor: boolean;
}

/**
 * Runtime-agnostic helper (aman dipakai di App Router maupun Pages Router API)
 * Memverifikasi JWT sesi, status aktif user, serta tokenVersion di database.
 * Query user & memberships dijalankan PARALEL agar memangkas 50% latensi auth.
 */
export async function getUserFromSessionToken(
  token: string | undefined
): Promise<CurrentUser | null> {
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const [[user], memberships] = await Promise.all([
    db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        nip: users.nip,
        jabatan: users.jabatan,
        role: users.role,
        signatureUrl: users.signatureUrl,
        isActive: users.isActive,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, payload.userId))
      .limit(1),
    db
      .select({
        teamId: teams.id,
        code: teams.code,
        name: teams.name,
        color: teams.color,
        defaultPerihal: teams.defaultPerihal,
        teamRole: teamMembers.teamRole,
        isActive: teams.isActive,
      })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id))
      .where(eq(teamMembers.userId, payload.userId)),
  ]);

  if (!user || !user.isActive) return null;

  const payloadTokenVersion = payload.tokenVersion ?? 1;
  if (payloadTokenVersion !== user.tokenVersion) {
    return null;
  }

  const activeTeams = memberships
    .filter((m) => m.isActive)
    .map((m) => ({
      teamId: m.teamId,
      code: m.code,
      name: m.name,
      color: m.color,
      defaultPerihal: m.defaultPerihal,
      teamRole: m.teamRole,
    }));

  const ledTeamIds = activeTeams
    .filter((t) => t.teamRole === "LEADER")
    .map((t) => t.teamId);

  const canMonitor =
    user.role === "ADMIN" ||
    user.role === "PIMPINAN" ||
    ledTeamIds.length > 0;

  return {
    id: user.id,
    username: user.username,
    name: user.name,
    nip: user.nip,
    jabatan: user.jabatan,
    role: user.role,
    signatureUrl: user.signatureUrl,
    isActive: user.isActive,
    teams: activeTeams,
    ledTeamIds,
    canMonitor,
  };
}
