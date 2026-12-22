import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { formTemplates, teamMembers, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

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
  formType: z
    .enum(["STANDARD", "SPKRT_2027", "CUSTOM_BUILDER"])
    .default("STANDARD"),
  formTemplateId: z.string().uuid().nullable().optional(),
  formSchema: z.record(z.string(), z.unknown()).nullable().optional(),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const isAdmin = currentUser.role === "ADMIN";

  const [allTeams, members] = await Promise.all([
    db
      .select({
        id: teams.id,
        code: teams.code,
        name: teams.name,
        defaultPerihal: teams.defaultPerihal,
        description: teams.description,
        color: teams.color,
        formType: teams.formType,
        formTemplateId: teams.formTemplateId,
        formTemplateName: formTemplates.name,
        linkedSchema: formTemplates.schema,
        legacySchema: teams.formSchema,
        isActive: teams.isActive,
        createdAt: teams.createdAt,
        updatedAt: teams.updatedAt,
      })
      .from(teams)
      .leftJoin(formTemplates, eq(teams.formTemplateId, formTemplates.id))
      .orderBy(asc(teams.name)),
    isAdmin
      ? db
          .select({
            teamId: teamMembers.teamId,
            userId: teamMembers.userId,
            teamRole: teamMembers.teamRole,
            userName: users.name,
            username: users.username,
          })
          .from(teamMembers)
          .innerJoin(users, eq(teamMembers.userId, users.id))
      : Promise.resolve([]),
  ]);

  // Non-Admin hanya menerima tim aktif miliknya (atau semua tim aktif jika belum punya penugasan), tanpa daftar anggota tim lain
  if (!isAdmin) {
    const activeTeams = allTeams.filter((t) => t.isActive);
    const assignedTeamIds = new Set(currentUser.teams.map((t) => t.teamId));
    const visibleTeams =
      assignedTeamIds.size > 0
        ? activeTeams.filter((t) => assignedTeamIds.has(t.id))
        : activeTeams;

    return NextResponse.json({
      teams: visibleTeams.map((t) => ({
        id: t.id,
        code: t.code,
        name: t.name,
        defaultPerihal: t.defaultPerihal,
        description: t.description,
        color: t.color,
        formType: t.formType,
        formTemplateId: t.formTemplateId,
        formTemplateName: t.formTemplateName,
        formSchema: t.linkedSchema ?? t.legacySchema ?? null,
        isActive: t.isActive,
        members: [],
      })),
    });
  }

  const byTeam = new Map<string, typeof members>();
  for (const m of members) {
    const arr = byTeam.get(m.teamId) || [];
    arr.push(m);
    byTeam.set(m.teamId, arr);
  }

  return NextResponse.json({
    teams: allTeams.map((t) => ({
      id: t.id,
      code: t.code,
      name: t.name,
      defaultPerihal: t.defaultPerihal,
      description: t.description,
      color: t.color,
      formType: t.formType,
      formTemplateId: t.formTemplateId,
      formTemplateName: t.formTemplateName,
      formSchema: t.linkedSchema ?? t.legacySchema ?? null,
      isActive: t.isActive,
      createdAt: t.createdAt,
      updatedAt: t.updatedAt,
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

    const resolvedFormType = parsed.data.formTemplateId
      ? "CUSTOM_BUILDER"
      : parsed.data.formType;

    const [created] = await db
      .insert(teams)
      .values({
        code: parsed.data.code,
        name: parsed.data.name,
        defaultPerihal: parsed.data.defaultPerihal,
        description: parsed.data.description || null,
        color: parsed.data.color,
        formType: resolvedFormType,
        formTemplateId:
          resolvedFormType === "CUSTOM_BUILDER"
            ? parsed.data.formTemplateId ?? null
            : null,
        formSchema: parsed.data.formSchema ?? null,
        isActive: true,
      })
      .returning();

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "TEAM_CREATE",
      targetType: "team",
      targetId: created.id,
      details: { code: created.code, name: created.name, formType: created.formType },
      req,
    });

    return NextResponse.json({ team: created }, { status: 201 });
  } catch (err) {
    console.error("Create team error:", err);
    return NextResponse.json({ error: "Gagal membuat tim" }, { status: 500 });
  }
}
