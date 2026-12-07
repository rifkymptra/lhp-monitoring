import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const createTeamSchema = z.object({
  code: z
    .string()
    .trim()
    .min(2, "Kode tim minimal 2 karakter")
    .max(40)
    .transform((s) => s.toUpperCase()),
  name: z.string().trim().min(2, "Nama tim wajib diisi").max(150),
  defaultPerihal: z.string().trim().min(3, "Template perihal wajib diisi"),
  description: z.string().trim().optional().nullable(),
  color: z.string().trim().default("#2563eb"),
  formType: z.enum(["STANDARD", "SPKRT_2027"]).default("STANDARD"),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const allTeams = await db.select().from(teams).orderBy(asc(teams.name));
  const members = await db
    .select({
      teamId: teamMembers.teamId,
      userId: teamMembers.userId,
      teamRole: teamMembers.teamRole,
      userName: users.name,
      username: users.username,
    })
    .from(teamMembers)
    .innerJoin(users, eq(teamMembers.userId, users.id));

  const byTeam = new Map<string, typeof members>();
  for (const m of members) {
    const arr = byTeam.get(m.teamId) || [];
    arr.push(m);
    byTeam.set(m.teamId, arr);
  }

  return NextResponse.json({
    teams: allTeams.map((t) => ({
      ...t,
      members: byTeam.get(t.id) || [],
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
    const parsed = createTeamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const existing = await db
      .select({ id: teams.id })
      .from(teams)
      .where(eq(teams.code, parsed.data.code))
      .limit(1);

    if (existing.length > 0) {
      return NextResponse.json(
        { error: `Kode tim '${parsed.data.code}' sudah ada` },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(teams)
      .values({
        code: parsed.data.code,
        name: parsed.data.name,
        defaultPerihal: parsed.data.defaultPerihal,
        description: parsed.data.description || null,
        color: parsed.data.color,
        formType: parsed.data.formType,
        isActive: true,
      })
      .returning();

    return NextResponse.json({ team: created }, { status: 201 });
  } catch (err) {
    console.error("Create team error:", err);
    return NextResponse.json({ error: "Gagal membuat tim" }, { status: 500 });
  }
}
