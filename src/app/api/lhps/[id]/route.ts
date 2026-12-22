import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import {
  evaluateGpsStatus,
  validateLhpDateForUser,
} from "@/lib/calendar-rules";
import { isValidUuid } from "@/lib/security";
import { deleteMediaFile } from "@/lib/storage";

const updateLhpSchema = z.object({
  teamId: z.string().uuid().optional(),
  taskDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
  destination: z.string().trim().min(2).max(255).optional(),
  perihal: z.string().trim().min(3).optional(),
  reportContent: z.string().optional(),
  formData: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.enum(["DRAFT", "FINAL"]).optional(),
});

async function fetchLhpWithAccessCheck(
  lhpId: string,
  currentUser: NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>
) {
  const [row] = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      teamId: lhps.teamId,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      formData: lhps.formData,
      status: lhps.status,
      createdAt: lhps.createdAt,
      updatedAt: lhps.updatedAt,
      userName: users.name,
      userNip: users.nip,
      userSignatureUrl: users.signatureUrl,
      teamCode: teams.code,
      teamName: teams.name,
      teamColor: teams.color,
      teamFormType: teams.formType,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .where(eq(lhps.id, lhpId))
    .limit(1);

  if (!row) return { status: 404 as const, lhp: null };

  const isOwner = row.userId === currentUser.id;
  const canView =
    isOwner ||
    currentUser.role === "ADMIN" ||
    currentUser.role === "PIMPINAN" ||
    currentUser.ledTeamIds.includes(row.teamId);

  if (!canView) return { status: 403 as const, lhp: null };

  const photos = await db
    .select()
    .from(lhpPhotos)
    .where(eq(lhpPhotos.lhpId, lhpId))
    .orderBy(asc(lhpPhotos.sortOrder), asc(lhpPhotos.createdAt));

  return {
    status: 200 as const,
    lhp: { ...row, photos },
    isOwner,
  };
}

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
  }
  const result = await fetchLhpWithAccessCheck(id, currentUser);
  if (result.status === 404) {
    return NextResponse.json({ error: "LHP tidak ditemukan" }, { status: 404 });
  }
  if (result.status === 403) {
    return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
  }

  return NextResponse.json({ lhp: result.lhp });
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
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
  }
  const [existing] = await db
    .select()
    .from(lhps)
    .where(eq(lhps.id, id))
    .limit(1);

  if (!existing) {
    return NextResponse.json({ error: "LHP tidak ditemukan" }, { status: 404 });
  }
  if (existing.userId !== currentUser.id && currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = updateLhpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const targetDate = d.taskDate ?? existing.taskDate;
    const targetTeamId = d.teamId ?? existing.teamId;

    if (d.teamId && d.teamId !== existing.teamId) {
      const [targetTeam] = await db
        .select({ id: teams.id, isActive: teams.isActive })
        .from(teams)
        .where(eq(teams.id, d.teamId))
        .limit(1);

      if (!targetTeam || !targetTeam.isActive) {
        return NextResponse.json(
          { error: "Tim/kegiatan tidak ditemukan atau sudah dinonaktifkan" },
          { status: 400 }
        );
      }

      if (
        currentUser.role !== "ADMIN" &&
        currentUser.teams.length > 0 &&
        !currentUser.teams.some((t) => t.teamId === d.teamId)
      ) {
        return NextResponse.json(
          { error: "Anda tidak terdaftar pada tim/kegiatan tersebut" },
          { status: 403 }
        );
      }
    }

    if (targetDate !== existing.taskDate || targetTeamId !== existing.teamId) {
      const check = await validateLhpDateForUser({
        userId: existing.userId,
        taskDate: targetDate,
        teamId: targetTeamId,
        excludeLhpId: id,
      });
      if (!check.allowed) {
        return NextResponse.json({ error: check.reason }, { status: 409 });
      }
    }

    const [updated] = await db
      .update(lhps)
      .set({
        ...(d.teamId !== undefined ? { teamId: d.teamId } : {}),
        ...(d.taskDate !== undefined ? { taskDate: d.taskDate } : {}),
        ...(d.destination !== undefined ? { destination: d.destination } : {}),
        ...(d.perihal !== undefined ? { perihal: d.perihal } : {}),
        ...(d.reportContent !== undefined
          ? { reportContent: d.reportContent }
          : {}),
        ...(d.formData !== undefined ? { formData: d.formData } : {}),
        ...(d.status !== undefined ? { status: d.status } : {}),
        updatedAt: new Date(),
      })
      .where(eq(lhps.id, id))
      .returning();

    // Jika taskDate berubah, evaluasi ulang status GPS semua foto pada LHP ini
    if (d.taskDate && d.taskDate !== existing.taskDate) {
      const photos = await db
        .select()
        .from(lhpPhotos)
        .where(eq(lhpPhotos.lhpId, id));
      for (const p of photos) {
        const newStatus = evaluateGpsStatus({
          latitude: p.latitude,
          longitude: p.longitude,
          capturedAt: p.capturedAt,
          taskDate: d.taskDate,
        });
        if (newStatus !== p.gpsStatus) {
          await db
            .update(lhpPhotos)
            .set({ gpsStatus: newStatus })
            .where(eq(lhpPhotos.id, p.id));
        }
      }
    }

    return NextResponse.json({ lhp: updated });
  } catch (err) {
    console.error("Update LHP error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui LHP" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
  }
  try {
    const [existing] = await db
      .select()
      .from(lhps)
      .where(eq(lhps.id, id))
      .limit(1);

    if (!existing) {
      return NextResponse.json({ error: "LHP tidak ditemukan" }, { status: 404 });
    }
    if (existing.userId !== currentUser.id && currentUser.role !== "ADMIN") {
      return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
    }

    const photos = await db
      .select({ storagePath: lhpPhotos.storagePath })
      .from(lhpPhotos)
      .where(eq(lhpPhotos.lhpId, id));

    await db.delete(lhps).where(eq(lhps.id, id));

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "LHP_DELETE",
      targetType: "lhp",
      targetId: id,
      details: {
        ownerUserId: existing.userId,
        teamId: existing.teamId,
        taskDate: existing.taskDate,
        destination: existing.destination,
      },
      req,
    });

    await Promise.all(
      photos.map(async (p) => {
        const [stillInBank, stillInLhp] = await Promise.all([
          db
            .select({ id: fieldPhotos.id })
            .from(fieldPhotos)
            .where(eq(fieldPhotos.storagePath, p.storagePath))
            .limit(1),
          db
            .select({ id: lhpPhotos.id })
            .from(lhpPhotos)
            .where(eq(lhpPhotos.storagePath, p.storagePath))
            .limit(1),
        ]);
        if (stillInBank.length === 0 && stillInLhp.length === 0) {
          await deleteMediaFile(p.storagePath);
        }
      })
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete LHP error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus LHP" },
      { status: 500 }
    );
  }
}
