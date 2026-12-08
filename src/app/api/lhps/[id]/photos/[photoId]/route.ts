import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos, lhps } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";
import { deleteMediaFile } from "@/lib/storage";

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string; photoId: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: lhpId, photoId } = await context.params;
  if (!isValidUuid(lhpId) || !isValidUuid(photoId)) {
    return NextResponse.json({ error: "ID tidak valid" }, { status: 400 });
  }
  const [lhp] = await db
    .select()
    .from(lhps)
    .where(eq(lhps.id, lhpId))
    .limit(1);

  if (!lhp) {
    return NextResponse.json({ error: "LHP tidak ditemukan" }, { status: 404 });
  }
  if (lhp.userId !== currentUser.id && currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
  }

  const [photo] = await db
    .select()
    .from(lhpPhotos)
    .where(and(eq(lhpPhotos.id, photoId), eq(lhpPhotos.lhpId, lhpId)))
    .limit(1);

  if (!photo) {
    return NextResponse.json(
      { error: "Foto tidak ditemukan" },
      { status: 404 }
    );
  }

  await db.delete(lhpPhotos).where(eq(lhpPhotos.id, photoId));

  // Jangan hapus file fisik jika foto masih tersimpan di Bank Foto Lapangan atau LHP lain
  const [stillInBank, stillInLhp] = await Promise.all([
    db
      .select({ id: fieldPhotos.id })
      .from(fieldPhotos)
      .where(eq(fieldPhotos.storagePath, photo.storagePath))
      .limit(1),
    db
      .select({ id: lhpPhotos.id })
      .from(lhpPhotos)
      .where(eq(lhpPhotos.storagePath, photo.storagePath))
      .limit(1),
  ]);

  if (stillInBank.length === 0 && stillInLhp.length === 0) {
    await deleteMediaFile(photo.storagePath);
  }

  return NextResponse.json({ ok: true });
}
