import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser, setSessionCookie } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const profileSchema = z.object({
  name: z.string().trim().min(2, "Nama minimal 2 karakter").max(150).optional(),
  nip: z.string().trim().max(40).nullable().optional(),
  jabatan: z.string().trim().max(120).nullable().optional(),
  currentPassword: z.string().optional(),
  newPassword: z.string().min(5, "Password baru minimal 5 karakter").optional(),
});

export async function PATCH(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = profileSchema.safeParse(body);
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

    if (parsed.data.newPassword) {
      if (!parsed.data.currentPassword) {
        return NextResponse.json(
          { error: "Masukkan password saat ini untuk mengganti password" },
          { status: 400 }
        );
      }

      const [dbUser] = await db
        .select()
        .from(users)
        .where(eq(users.id, currentUser.id))
        .limit(1);

      const valid = await bcrypt.compare(
        parsed.data.currentPassword,
        dbUser.passwordHash
      );
      if (!valid) {
        return NextResponse.json(
          { error: "Password saat ini salah" },
          { status: 400 }
        );
      }

      updateData.passwordHash = await bcrypt.hash(parsed.data.newPassword, 10);
      const nextTokenVersion = (dbUser.tokenVersion ?? 1) + 1;
      updateData.tokenVersion = nextTokenVersion;

      await db
        .update(users)
        .set(updateData)
        .where(eq(users.id, currentUser.id));

      // Perbarui cookie sesi perangkat saat ini dengan tokenVersion baru (perangkat lain otomatis logout)
      await setSessionCookie({
        userId: currentUser.id,
        username: currentUser.username,
        role: currentUser.role,
        tokenVersion: nextTokenVersion,
      });

      await recordAuditLog({
        actorId: currentUser.id,
        actorUsername: currentUser.username,
        action: "PASSWORD_CHANGE",
        targetType: "user",
        targetId: currentUser.id,
        details: { selfService: true },
        req,
      });

      return NextResponse.json({ ok: true });
    }

    await db
      .update(users)
      .set(updateData)
      .where(eq(users.id, currentUser.id));

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Update profile error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan profil" },
      { status: 500 }
    );
  }
}
