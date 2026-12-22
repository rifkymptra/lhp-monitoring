import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const createUserSchema = z.object({
  username: z
    .string()
    .trim()
    .min(5, "Username minimal 5 karakter")
    .max(64)
    .regex(/^[a-zA-Z0-9._-]+$/, "Username hanya boleh huruf, angka, titik, underscore, strip"),
  password: z.string().min(5, "Password minimal 5 karakter"),
  name: z.string().trim().min(2, "Nama wajib diisi").max(150),
  nip: z.string().trim().max(40).optional().nullable(),
  jabatan: z.string().trim().max(120).optional().nullable(),
  role: z.enum(["ADMIN", "PIMPINAN", "PEGAWAI"]).default("PEGAWAI"),
  teamAssignments: z
    .array(
      z.object({
        teamId: z.string().uuid(),
        teamRole: z.enum(["LEADER", "MEMBER"]),
      })
    )
    .optional(),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [allUsers, memberships] = await Promise.all([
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
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(asc(users.name)),
    db
      .select({
        userId: teamMembers.userId,
        teamId: teamMembers.teamId,
        teamRole: teamMembers.teamRole,
        teamCode: teams.code,
        teamName: teams.name,
        teamColor: teams.color,
      })
      .from(teamMembers)
      .innerJoin(teams, eq(teamMembers.teamId, teams.id)),
  ]);

  const membersByUser = new Map<string, typeof memberships>();
  for (const m of memberships) {
    const arr = membersByUser.get(m.userId) || [];
    arr.push(m);
    membersByUser.set(m.userId, arr);
  }

  return NextResponse.json({
    users: allUsers.map((u) => ({
      ...u,
      teams: membersByUser.get(u.id) || [],
    })),
  });
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = createUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const username = parsed.data.username.toLowerCase();
    const existing = await db
      .select({ id: users.id })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: `Username '${username}' sudah digunakan` },
        { status: 409 }
      );
    }

    const passwordHash = await bcrypt.hash(parsed.data.password, 10);
    const [created] = await db
      .insert(users)
      .values({
        username,
        passwordHash,
        name: parsed.data.name,
        nip: parsed.data.nip || null,
        jabatan: parsed.data.jabatan || null,
        role: parsed.data.role,
        isActive: true,
      })
      .returning({
        id: users.id,
        username: users.username,
        name: users.name,
        role: users.role,
      });

    if (parsed.data.teamAssignments && parsed.data.teamAssignments.length > 0) {
      await db
        .insert(teamMembers)
        .values(
          parsed.data.teamAssignments.map((a) => ({
            teamId: a.teamId,
            userId: created.id,
            teamRole: a.teamRole,
          }))
        )
        .onConflictDoNothing();
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "USER_CREATE",
      targetType: "user",
      targetId: created.id,
      details: { username: created.username, name: created.name, role: created.role },
      req,
    });

    return NextResponse.json({ user: created }, { status: 201 });
  } catch (err) {
    console.error("Admin create user error:", err);
    return NextResponse.json(
      { error: "Gagal membuat akun pegawai" },
      { status: 500 }
    );
  }
}
