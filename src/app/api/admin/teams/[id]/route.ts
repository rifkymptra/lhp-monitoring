import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teamMembers, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { isValidUuid } from "@/lib/security";

const updateTeamSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  defaultPerihal: z.string().trim().min(3).optional(),
  description: z.string().trim().nullable().optional(),
  color: z.string().trim().optional(),
  formType: z.enum(["STANDARD", "SPKRT_2027", "CUSTOM_BUILDER"]).optional(),
  formTemplateId: z.string().uuid().nullable().optional(),
  formSchema: z.record(z.string(), z.unknown()).nullable().optional(),
  isActive: z.boolean().optional(),
  members: z
    .array(
      z.object({
        userId: z.string().uuid(),
        teamRole: z.enum(["LEADER", "MEMBER"]),
      })
    )
    .optional(),
});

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
    return NextResponse.json({ error: "ID tim tidak valid" }, { status: 400 });
  }
  try {
    const body = await req.json();
    const parsed = updateTeamSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const updateData: Record<string, unknown> = { updatedAt: new Date() };
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.defaultPerihal !== undefined)
      updateData.defaultPerihal = parsed.data.defaultPerihal;
    if (parsed.data.description !== undefined)
      updateData.description = parsed.data.description || null;
    if (parsed.data.color !== undefined) updateData.color = parsed.data.color;
    if (parsed.data.formType !== undefined)
      updateData.formType = parsed.data.formType;
    if (parsed.data.formTemplateId !== undefined)
      updateData.formTemplateId = parsed.data.formTemplateId;
    if (parsed.data.formSchema !== undefined)
      updateData.formSchema = parsed.data.formSchema;
    if (parsed.data.isActive !== undefined)
      updateData.isActive = parsed.data.isActive;

    await db.transaction(async (tx) => {
      await tx.update(teams).set(updateData).where(eq(teams.id, id));

      if (parsed.data.members !== undefined) {
        await tx.delete(teamMembers).where(eq(teamMembers.teamId, id));
        if (parsed.data.members.length > 0) {
          await tx.insert(teamMembers).values(
            parsed.data.members.map((m) => ({
              teamId: id,
              userId: m.userId,
              teamRole: m.teamRole,
            }))
          );
        }
      }
    });

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "TEAM_UPDATE",
      targetType: "team",
      targetId: id,
      details: {
        formType: parsed.data.formType,
        formTemplateId: parsed.data.formTemplateId,
        isActive: parsed.data.isActive,
        membersUpdated: parsed.data.members !== undefined,
      },
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update team error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui tim" },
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
    return NextResponse.json({ error: "ID tim tidak valid" }, { status: 400 });
  }
  try {
    const [deleted] = await db
      .delete(teams)
      .where(eq(teams.id, id))
      .returning({ id: teams.id, code: teams.code, name: teams.name });

    if (deleted) {
      await recordAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        action: "TEAM_DELETE",
        targetType: "team",
        targetId: deleted.id,
        details: { code: deleted.code, name: deleted.name },
        req,
      });
    }
    return NextResponse.json({ ok: true });
  } catch {
    return NextResponse.json(
      {
        error:
          "Tim tidak dapat dihapus karena sudah memiliki data LHP. Nonaktifkan saja tim ini.",
      },
      { status: 409 }
    );
  }
}
