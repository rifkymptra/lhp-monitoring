import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";
import { deleteMediaFile } from "@/lib/storage";

const patchSchema = z.object({
  note: z.string().trim().max(255).nullable().optional(),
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
    return NextResponse.json({ error: "ID foto tidak valid" }, { status: 400 });
  }
  try {
    const body = await req.json();
    const parsed = patchSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json({ error: "Input tidak valid" }, { status: 400 });
    }

    const [updated] = await db
      .update(fieldPhotos)
      .set({ note: parsed.data.note || null })
      .where(and(eq(fieldPhotos.id, id), eq(fieldPhotos.userId, currentUser.id)))
      .returning();

    if (!updated) {
      return NextResponse.json(
        { error: "Foto tidak ditemukan" },
        { status: 404 }
      );
    }

    return NextResponse.json({ photo: updated });
  } catch (err) {
    console.error("Update field photo error:", err);
    return NextResponse.json(
      { error: "Gagal memperbarui catatan foto" },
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
    return NextResponse.json({ error: "ID foto tidak valid" }, { status: 400 });
  }
  try {
    const [existing] = await db
      .select()
      .from(fieldPhotos)
      .where(and(eq(fieldPhotos.id, id), eq(fieldPhotos.userId, currentUser.id)))
      .limit(1);

    if (!existing) {
      return NextResponse.json(
        { error: "Foto tidak ditemukan" },
        { status: 404 }
      );
    }

    await db.delete(fieldPhotos).where(eq(fieldPhotos.id, id));

    // Hanya hapus file fisik jika tidak sedang dipakai di lhp_photos mana pun
    const stillReferenced = await db
      .select({ id: lhpPhotos.id })
      .from(lhpPhotos)
      .where(eq(lhpPhotos.storagePath, existing.storagePath))
      .limit(1);

    if (stillReferenced.length === 0) {
      await deleteMediaFile(existing.storagePath);
    }

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete field photo error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus foto" },
      { status: 500 }
    );
  }
}
