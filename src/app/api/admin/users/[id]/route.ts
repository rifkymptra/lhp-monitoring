import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { teamMembers, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const updateUserSchema = z.object({
  name: z.string().trim().min(2).max(150).optional(),
  nip: z.string().trim().max(40).nullable().optional(),
  jabatan: z.string().trim().max(120).nullable().optional(),
  role: z.enum(["ADMIN", "PIMPINAN", "PEGAWAI"]).optional(),
  isActive: z.boolean().optional(),
  newPassword: z.string().min(6, "Password minimal 6 karakter").optional(),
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

  try {
    const body = await req.json();
    const parsed = updateUserSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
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

    await db.update(users).set(updateData).where(eq(users.id, id));

    if (parsed.data.teamAssignments !== undefined) {
      await db.delete(teamMembers).where(eq(teamMembers.userId, id));
      if (parsed.data.teamAssignments.length > 0) {
        await db.insert(teamMembers).values(
          parsed.data.teamAssignments.map((a) => ({
            teamId: a.teamId,
            userId: id,
            teamRole: a.teamRole,
          }))
        );
      }
    }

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
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (id === currentUser.id) {
    return NextResponse.json(
      { error: "Tidak dapat menghapus akun sendiri" },
      { status: 400 }
    );
  }

  await db.delete(users).where(eq(users.id, id));
  return NextResponse.json({ ok: true });
}
