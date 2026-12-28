import { NextResponse } from "next/server";
import { and, eq, ne } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calendarPlans, lhps, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";

const updatePlanSchema = z.object({
  planDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid")
    .optional(),
  teamId: z.string().uuid("Tim/kegiatan tidak valid").optional(),
  note: z.string().trim().max(255).nullable().optional(),
});

function canModifyPlan(
  currentUser: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>,
  plan: { userId: string; teamId: string }
): boolean {
  if (currentUser.role === "ADMIN") return true;
  if (plan.userId === currentUser.id) return true;
  if (currentUser.ledTeamIds.includes(plan.teamId)) return true;
  return false;
}

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID penanda tidak valid" }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select()
      .from(calendarPlans)
      .where(eq(calendarPlans.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Penanda tanggal tidak ditemukan" },
        { status: 404 }
      );
    }

    if (!canModifyPlan(currentUser, existing)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah penanda tanggal ini" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updatePlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nextDate = d.planDate || existing.planDate;
    const nextTeamId = d.teamId || existing.teamId;

    if (d.teamId && d.teamId !== existing.teamId) {
      const [team] = await db
        .select({ id: teams.id, isActive: teams.isActive })
        .from(teams)
        .where(eq(teams.id, d.teamId))
        .limit(1);
      if (!team || !team.isActive) {
        return NextResponse.json(
          { error: "Tim/kegiatan tidak ditemukan atau tidak aktif" },
          { status: 400 }
        );
      }
    }

    // Jika tanggal digeser, pastikan tanggal tujuan belum punya LHP / penanda lain
    if (nextDate !== existing.planDate) {
      const [lhpConflict, planConflict] = await Promise.all([
        db
          .select({ id: lhps.id })
          .from(lhps)
          .where(
            and(eq(lhps.userId, existing.userId), eq(lhps.taskDate, nextDate))
          )
          .limit(1),
        db
          .select({ id: calendarPlans.id })
          .from(calendarPlans)
          .where(
            and(
              eq(calendarPlans.userId, existing.userId),
              eq(calendarPlans.planDate, nextDate),
              ne(calendarPlans.id, existing.id)
            )
          )
          .limit(1),
      ]);

      if (lhpConflict.length > 0) {
        return NextResponse.json(
          { error: "Tanggal tujuan sudah memiliki LHP. Pilih tanggal lain." },
          { status: 409 }
        );
      }
      if (planConflict.length > 0) {
        return NextResponse.json(
          {
            error:
              "Tanggal tujuan sudah memiliki penanda rencana lain. Pilih tanggal kosong.",
          },
          { status: 409 }
        );
      }
    }

    const [updated] = await db
      .update(calendarPlans)
      .set({
        planDate: nextDate,
        teamId: nextTeamId,
        note: d.note !== undefined ? d.note || null : existing.note,
        updatedAt: new Date(),
      })
      .where(eq(calendarPlans.id, id))
      .returning();

    return NextResponse.json({ plan: updated });
  } catch (err) {
    console.error("Update calendar plan error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui penanda tanggal" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID penanda tidak valid" }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select()
      .from(calendarPlans)
      .where(eq(calendarPlans.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Penanda tanggal tidak ditemukan" },
        { status: 404 }
      );
    }

    if (!canModifyPlan(currentUser, existing)) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus penanda tanggal ini" },
        { status: 403 }
      );
    }

    await db.delete(calendarPlans).where(eq(calendarPlans.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete calendar plan error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus penanda tanggal" },
      { status: 500 }
    );
  }
}
