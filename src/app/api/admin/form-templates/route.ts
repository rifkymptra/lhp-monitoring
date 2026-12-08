import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { formTemplates, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const createTemplateSchema = z.object({
  name: z.string().trim().min(2, "Nama template minimal 2 karakter").max(150),
  description: z.string().trim().max(500).optional().nullable(),
  schema: z.record(z.string(), z.unknown()),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const [allTemplates, linkedTeams] = await Promise.all([
    db.select().from(formTemplates).orderBy(desc(formTemplates.updatedAt)),
    db
      .select({
        id: teams.id,
        code: teams.code,
        name: teams.name,
        color: teams.color,
        formTemplateId: teams.formTemplateId,
      })
      .from(teams),
  ]);

  const teamsByTemplate = new Map<
    string,
    Array<{ id: string; code: string; name: string; color: string }>
  >();
  for (const t of linkedTeams) {
    if (!t.formTemplateId) continue;
    const arr = teamsByTemplate.get(t.formTemplateId) || [];
    arr.push({ id: t.id, code: t.code, name: t.name, color: t.color });
    teamsByTemplate.set(t.formTemplateId, arr);
  }

  return NextResponse.json({
    templates: allTemplates.map((tpl) => ({
      ...tpl,
      usedByTeams: teamsByTemplate.get(tpl.id) || [],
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
    const parsed = createTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(formTemplates)
      .values({
        name: parsed.data.name,
        description: parsed.data.description || null,
        schema: parsed.data.schema,
        createdById: currentUser.id,
      })
      .returning();

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "TEMPLATE_CREATE",
      targetType: "form_template",
      targetId: created.id,
      details: { name: created.name },
      req,
    });

    return NextResponse.json({ template: created }, { status: 201 });
  } catch (err) {
    console.error("Create form template error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan template form" },
      { status: 500 }
    );
  }
}
