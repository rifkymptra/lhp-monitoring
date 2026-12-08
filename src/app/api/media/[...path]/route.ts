import { NextResponse } from "next/server";
import { and, eq } from "drizzle-orm";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos, lhps, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isSafeStoragePath, validateImageMagicBytes } from "@/lib/security";
import { readMediaFile } from "@/lib/storage";

/**
 * GET /api/media/[folder]/[filename]
 * Proxy media privat terautentikasi (tanda tangan & foto dokumentasi lapangan).
 * Memeriksa sesi login & hak akses sebelum mengirimkan berkas dari Supabase/local storage.
 */
export async function GET(
  _req: Request,
  context: { params: Promise<{ path: string[] }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { path: segments } = await context.params;
  if (!Array.isArray(segments) || segments.length !== 2) {
    return NextResponse.json({ error: "Path media tidak valid" }, { status: 400 });
  }

  const [folder, fileName] = segments;
  const storagePath = `${folder}/${fileName}`;
  if (!isSafeStoragePath(storagePath)) {
    return NextResponse.json({ error: "Path media tidak valid" }, { status: 400 });
  }

  // Otorisasi fine-grained berdasarkan jenis berkas
  const isGlobalViewer =
    currentUser.role === "ADMIN" || currentUser.role === "PIMPINAN";

  if (!isGlobalViewer) {
    if (folder === "signatures") {
      // Pemilik tanda tangan sendiri, atau Ketua Tim yang memantau anggota
      if (!currentUser.canMonitor) {
        const [owned] = await db
          .select({ id: users.id })
          .from(users)
          .where(
            and(
              eq(users.id, currentUser.id),
              eq(users.signaturePath, storagePath)
            )
          )
          .limit(1);
        if (!owned) {
          return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
        }
      }
    } else if (folder === "lhp-photos") {
      // Cek kepemilikan di Bank Foto atau LHP (atau Ketua Tim dari LHP tsb)
      const [ownedFieldPhoto, linkedLhps] = await Promise.all([
        db
          .select({ id: fieldPhotos.id })
          .from(fieldPhotos)
          .where(
            and(
              eq(fieldPhotos.storagePath, storagePath),
              eq(fieldPhotos.userId, currentUser.id)
            )
          )
          .limit(1),
        db
          .select({
            lhpUserId: lhps.userId,
            lhpTeamId: lhps.teamId,
          })
          .from(lhpPhotos)
          .innerJoin(lhps, eq(lhpPhotos.lhpId, lhps.id))
          .where(eq(lhpPhotos.storagePath, storagePath)),
      ]);

      const allowedViaLhp = linkedLhps.some(
        (row) =>
          row.lhpUserId === currentUser.id ||
          currentUser.ledTeamIds.includes(row.lhpTeamId)
      );

      if (ownedFieldPhoto.length === 0 && !allowedViaLhp) {
        return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
      }
    }
  }

  const buffer = await readMediaFile(storagePath);
  if (!buffer) {
    return NextResponse.json({ error: "Media tidak ditemukan" }, { status: 404 });
  }

  const checked = validateImageMagicBytes(buffer);
  const contentType = checked.ok ? checked.contentType : "application/octet-stream";

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "X-Content-Type-Options": "nosniff",
      "Cache-Control": "private, max-age=3600",
    },
  });
}
