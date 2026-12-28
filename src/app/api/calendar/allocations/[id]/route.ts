import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teamAllocations, teamAllocationUsers } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";

const updateAllocationSchema = z
  .object({
    title: z.string().trim().min(2).max(180).optional(),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai tidak valid")
      .optional(),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal selesai tidak valid")
      .optional(),
    targetCount: z.number().int().min(1).max(31).optional(),
    note: z.string().trim().max(500).nullable().optional(),
    applyToAllMembers: z.boolean().optional(),
    userIds: z.array(z.string().uuid()).optional(),
  });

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
    return NextResponse.json({ error: "ID alokasi tidak valid" }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select()
      .from(teamAllocations)
      .where(eq(teamAllocations.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Alokasi kegiatan tidak ditemukan" },
        { status: 404 }
      );
    }

    const canManageTeam =
      currentUser.role === "ADMIN" ||
      currentUser.ledTeamIds.includes(existing.teamId);
    if (!canManageTeam) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin mengubah alokasi ini" },
        { status: 403 }
      );
    }

    const body = await req.json();
    const parsed = updateAllocationSchema.safeParse({
      ...body,
      targetCount:
        body?.targetCount !== undefined ? Number(body.targetCount) : undefined,
    });
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const nextStart = d.startDate || existing.startDate;
    const nextEnd = d.endDate || existing.endDate;
    if (nextEnd < nextStart) {
      return NextResponse.json(
        { error: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai" },
        { status: 400 }
      );
    }

    const nextApplyAll = d.applyToAllMembers ?? existing.applyToAllMembers;
    const uniqueUserIds = d.userIds ? Array.from(new Set(d.userIds)) : null;

    if (!nextApplyAll && uniqueUserIds && uniqueUserIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 pegawai bila tidak berlaku untuk semua anggota tim" },
        { status: 400 }
      );
    }

    const updated = await db.transaction(async (tx) => {
      const [row] = await tx
        .update(teamAllocations)
        .set({
          title: d.title ?? existing.title,
          startDate: nextStart,
          endDate: nextEnd,
          targetCount: d.targetCount ?? existing.targetCount,
          note: d.note !== undefined ? d.note || null : existing.note,
          applyToAllMembers: nextApplyAll,
          updatedAt: new Date(),
        })
        .where(eq(teamAllocations.id, id))
        .returning();

      if (d.applyToAllMembers !== undefined || uniqueUserIds !== null) {
        await tx
          .delete(teamAllocationUsers)
          .where(eq(teamAllocationUsers.allocationId, id));
        if (!nextApplyAll && uniqueUserIds && uniqueUserIds.length > 0) {
          await tx.insert(teamAllocationUsers).values(
            uniqueUserIds.map((uid) => ({
              allocationId: id,
              userId: uid,
            }))
          );
        }
      }

      return row;
    });

    return NextResponse.json({ allocation: updated });
  } catch (err) {
    console.error("Update team allocation error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui alokasi kegiatan" },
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
    return NextResponse.json({ error: "ID alokasi tidak valid" }, { status: 400 });
  }

  try {
    const [existing] = await db
      .select()
      .from(teamAllocations)
      .where(eq(teamAllocations.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Alokasi kegiatan tidak ditemukan" },
        { status: 404 }
      );
    }

    const canManageTeam =
      currentUser.role === "ADMIN" ||
      currentUser.ledTeamIds.includes(existing.teamId);
    if (!canManageTeam) {
      return NextResponse.json(
        { error: "Anda tidak memiliki izin menghapus alokasi ini" },
        { status: 403 }
      );
    }

    await db.delete(teamAllocations).where(eq(teamAllocations.id, id));
    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete team allocation error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus alokasi kegiatan" },
      { status: 500 }
    );
  }
}
