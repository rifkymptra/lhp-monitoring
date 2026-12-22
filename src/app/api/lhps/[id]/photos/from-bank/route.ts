import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { fieldPhotos, lhpPhotos, lhps } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { evaluateGpsStatus } from "@/lib/calendar-rules";
import { isValidUuid } from "@/lib/security";
import { resolvePhotoLocationLabel } from "@/lib/reverse-geocode";

const attachSchema = z.object({
  fieldPhotoIds: z.array(z.string().uuid()).min(1, "Pilih minimal 1 foto"),
});

export async function POST(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id: lhpId } = await context.params;
  if (!isValidUuid(lhpId)) {
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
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

  try {
    const body = await req.json();
    const parsed = attachSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const bankItems = await db
      .select()
      .from(fieldPhotos)
      .where(
        and(
          eq(fieldPhotos.userId, lhp.userId),
          inArray(fieldPhotos.id, parsed.data.fieldPhotoIds)
        )
      );

    if (bankItems.length === 0) {
      return NextResponse.json(
        { error: "Foto dari Bank Foto tidak ditemukan" },
        { status: 404 }
      );
    }

    const existingPhotos = await db
      .select({ id: lhpPhotos.id })
      .from(lhpPhotos)
      .where(eq(lhpPhotos.lhpId, lhpId));

    const insertedPhotos = [];
    let order = existingPhotos.length;

    for (const item of bankItems) {
      let locationLabel = item.locationLabel ?? null;
      if (
        !locationLabel &&
        item.latitude !== null &&
        item.longitude !== null
      ) {
        locationLabel = await resolvePhotoLocationLabel(
          item.latitude,
          item.longitude,
          item.accuracyMeters
        );
        if (locationLabel) {
          await db
            .update(fieldPhotos)
            .set({ locationLabel })
            .where(eq(fieldPhotos.id, item.id));
        }
      }

      const gpsStatus = evaluateGpsStatus({
        latitude: item.latitude,
        longitude: item.longitude,
        capturedAt: item.capturedAt,
        taskDate: lhp.taskDate,
      });

      const [created] = await db
        .insert(lhpPhotos)
        .values({
          lhpId,
          imageUrl: item.imageUrl,
          storagePath: item.storagePath,
          caption: item.note || null,
          source: "LIVE_CAMERA",
          latitude: item.latitude,
          longitude: item.longitude,
          accuracyMeters: item.accuracyMeters,
          locationLabel,
          capturedAt: item.capturedAt,
          exifDevice: item.exifDevice || "Bank Foto Lapangan (Live GPS)",
          gpsStatus,
          sortOrder: order++,
        })
        .returning();

      insertedPhotos.push(created);
    }

    await db
      .update(fieldPhotos)
      .set({ usedInLhpId: lhpId })
      .where(
        inArray(
          fieldPhotos.id,
          bankItems.map((b) => b.id)
        )
      );

    return NextResponse.json({ photos: insertedPhotos }, { status: 201 });
  } catch (err) {
    console.error("Attach bank photos error:", err);
    return NextResponse.json(
      { error: "Gagal melampirkan foto dari Bank Foto" },
      { status: 500 }
    );
  }
}
