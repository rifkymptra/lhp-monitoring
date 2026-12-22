import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { formTemplates, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { isValidUuid } from "@/lib/security";

const updateTemplateSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  description: z.string().trim().max(500).nullable().optional(),
  schema: z.record(z.string(), z.unknown()).optional(),
});

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID template tidak valid" }, { status: 400 });
  }
  const [template] = await db
    .select()
    .from(formTemplates)
    .where(eq(formTemplates.id, id))
    .limit(1);

  if (!template) {
    return NextResponse.json(
      { error: "Template tidak ditemukan" },
      { status: 404 }
    );
  }

  const usedByTeams = await db
    .select({
      id: teams.id,
      code: teams.code,
      name: teams.name,
    })
    .from(teams)
    .where(eq(teams.formTemplateId, id));

  return NextResponse.json({ template: { ...template, usedByTeams } });
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID template tidak valid" }, { status: 400 });
  }
  try {
    const body = await req.json();
    const parsed = updateTemplateSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.description !== undefined)
      updateData.description = parsed.data.description || null;
    if (parsed.data.schema !== undefined)
      updateData.schema = parsed.data.schema;

    const [updated] = await db
      .update(formTemplates)
      .set(updateData)
      .where(eq(formTemplates.id, id))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Template tidak ditemukan" },
        { status: 404 }
      );
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "TEMPLATE_UPDATE",
      targetType: "form_template",
      targetId: updated.id,
      details: { name: updated.name },
      req,
    });

    return NextResponse.json({ template: updated });
  } catch (err) {
    console.error("Update form template error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui template form" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID template tidak valid" }, { status: 400 });
  }

  try {
    const deleted = await db.transaction(async (tx) => {
      // Kembalikan tim yang memakai template ini ke mode STANDARD sebelum menghapus template
      await tx
        .update(teams)
        .set({
          formType: "STANDARD",
          formTemplateId: null,
          updatedAt: new Date(),
        })
        .where(eq(teams.formTemplateId, id));

      const [removed] = await tx
        .delete(formTemplates)
        .where(eq(formTemplates.id, id))
        .returning({ id: formTemplates.id, name: formTemplates.name });
      return removed;
    });

    if (deleted) {
      await recordAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        action: "TEMPLATE_DELETE",
        targetType: "form_template",
        targetId: deleted.id,
        details: { name: deleted.name },
        req,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete form template error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus template form" },
      { status: 500 }
    );
  }
}
