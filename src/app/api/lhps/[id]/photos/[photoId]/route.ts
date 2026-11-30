import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { lhpPhotos, lhps } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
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
  await deleteMediaFile(photo.storagePath);

  return NextResponse.json({ ok: true });
}
