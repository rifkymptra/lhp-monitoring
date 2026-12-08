import { cookies } from "next/headers";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users, teamMembers, teams } from "@/db/schema";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session";

export { SESSION_COOKIE_NAME, createSessionToken, verifySessionToken };
export type { SessionPayload };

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

export async function setSessionCookie(payload: SessionPayload) {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

export async function getCurrentUser(): Promise<CurrentUser | null> {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) return null;

  const payload = await verifySessionToken(token);
  if (!payload) return null;

  const [user] = await db
    .select()
    .from(users)
    .where(eq(users.id, payload.userId))
    .limit(1);

  if (!user || !user.isActive) return null;

  // Tolak token lama jika password atau role pengguna sudah diubah (tokenVersion naik)
  const payloadTokenVersion = payload.tokenVersion ?? 1;
  if (payloadTokenVersion !== user.tokenVersion) {
    return null;
  }

  const memberships = await db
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
    .where(eq(teamMembers.userId, user.id));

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
