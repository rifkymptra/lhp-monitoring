import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos, lhps, teamMembers, users } from "@/db/schema";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { isValidUuid } from "@/lib/security";
import { deleteMediaFile } from "@/lib/storage";

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  nip: z.string().trim().max(40).nullable().optional(),
  jabatan: z.string().trim().max(120).nullable().optional(),
  role: z.enum(["ADMIN", "PIMPINAN", "PEGAWAI"]).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(5, "Password minimal 5 karakter").optional(),
  teamAssignments: z
    .array(
      z.object({
        teamId: z.string().uuid(),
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
    return NextResponse.json({ error: "ID pegawai tidak valid" }, { status: 400 });
  }

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const [targetUser] = await db
      .select({
        id: users.id,
        username: users.username,
        role: users.role,
        isActive: users.isActive,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.id, id))
      .limit(1);

    if (!targetUser) {
      return NextResponse.json(
        { error: "Pegawai tidak ditemukan" },
        { status: 404 }
      );
    }

    const updateData: Record<string, unknown> = {
      updatedAt: new Date(),
    };
    if (parsed.data.name !== undefined) updateData.name = parsed.data.name;
    if (parsed.data.nip !== undefined) updateData.nip = parsed.data.nip || null;
    if (parsed.data.jabatan !== undefined)
      updateData.jabatan = parsed.data.jabatan || null;
    if (parsed.data.role !== undefined) updateData.role = parsed.data.role;
    if (parsed.data.isActive !== undefined)
      updateData.isActive = parsed.data.isActive;
    if (parsed.data.newPassword) {
      updateData.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
    }

    // Cabut semua token lama jika password direset, role diubah, atau akun dinonaktifkan
    const shouldRevokeSessions =
      Boolean(parsed.data.newPassword) ||
      (parsed.data.role !== undefined && parsed.data.role !== targetUser.role) ||
      parsed.data.isActive === false;

    const nextTokenVersion = shouldRevokeSessions
      ? (targetUser.tokenVersion ?? 1) + 1
      : targetUser.tokenVersion;

    if (shouldRevokeSessions) {
      updateData.tokenVersion = nextTokenVersion;
    }

    await db.transaction(async (tx) => {
      await tx.update(users).set(updateData).where(eq(users.id, id));

      if (parsed.data.teamAssignments !== undefined) {
        await tx.delete(teamMembers).where(eq(teamMembers.userId, id));
        if (parsed.data.teamAssignments.length > 0) {
          await tx.insert(teamMembers).values(
            parsed.data.teamAssignments.map((a) => ({
              teamId: a.teamId,
              userId: id,
              teamRole: a.teamRole,
            }))
          );
        }
      }
    });

    // Jika Admin mengubah password/role akunnya sendiri, segarkan cookie agar tidak langsung ter-logout
    if (shouldRevokeSessions && id === currentUser.id && parsed.data.isActive !== false) {
      await setSessionCookie({
        userId: targetUser.id,
        username: targetUser.username,
        role: parsed.data.role ?? targetUser.role,
        tokenVersion: nextTokenVersion,
      });
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "USER_UPDATE",
      targetType: "user",
      targetId: id,
      details: {
        targetUsername: targetUser.username,
        roleChanged: parsed.data.role !== undefined ? parsed.data.role : undefined,
        passwordReset: Boolean(parsed.data.newPassword),
        isActive: parsed.data.isActive,
        sessionsRevoked: shouldRevokeSessions,
      },
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin update user error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui data pegawai" },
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
    return NextResponse.json({ error: "ID pegawai tidak valid" }, { status: 400 });
  }
  if (id === currentUser.id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun sendiri" },
      { status: 400 }
    );
  }

  try {
    // Kumpulkan seluruh file media milik pegawai sebelum cascade delete agar tidak jadi orphan files di Storage
    const [[userMedia], userFieldPhotos, userLhpPhotos] = await Promise.all([
      db
        .select({ signaturePath: users.signaturePath })
        .from(users)
        .where(eq(users.id, id))
        .limit(1),
      db
        .select({ storagePath: fieldPhotos.storagePath })
        .from(fieldPhotos)
        .where(eq(fieldPhotos.userId, id)),
      db
        .select({ storagePath: lhpPhotos.storagePath })
        .from(lhpPhotos)
        .innerJoin(lhps, eq(lhpPhotos.lhpId, lhps.id))
        .where(eq(lhps.userId, id)),
    ]);

    const candidatePaths = Array.from(
      new Set(
        [
          userMedia?.signaturePath,
          ...userFieldPhotos.map((p) => p.storagePath),
          ...userLhpPhotos.map((p) => p.storagePath),
        ].filter((p): p is string => Boolean(p))
      )
    );

    const [deleted] = await db
      .delete(users)
      .where(eq(users.id, id))
      .returning({ id: users.id, username: users.username, name: users.name });

    if (deleted) {
      if (candidatePaths.length > 0) {
        // Pastikan tidak menghapus path yang masih direferensikan user lain
        const [stillInField, stillInLhp] = await Promise.all([
          db
            .select({ storagePath: fieldPhotos.storagePath })
            .from(fieldPhotos)
            .where(inArray(fieldPhotos.storagePath, candidatePaths)),
          db
            .select({ storagePath: lhpPhotos.storagePath })
            .from(lhpPhotos)
            .where(inArray(lhpPhotos.storagePath, candidatePaths)),
        ]);
        const stillUsed = new Set([
          ...stillInField.map((r) => r.storagePath),
          ...stillInLhp.map((r) => r.storagePath),
        ]);
        const toDelete = candidatePaths.filter((p) => !stillUsed.has(p));
        await Promise.all(toDelete.map((p) => deleteMediaFile(p)));
      }

      await recordAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        action: "USER_DELETE",
        targetType: "user",
        targetId: deleted.id,
        details: {
          username: deleted.username,
          name: deleted.name,
          cleanedMediaCount: candidatePaths.length,
        },
        req,
      });
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Admin delete user error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus akun pegawai" },
      { status: 500 }
    );
  }
}
