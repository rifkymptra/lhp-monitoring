import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { lhpPhotos, lhps } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { evaluateGpsStatus } from "@/lib/calendar-rules";
import { isValidUuid, validateImageMagicBytes } from "@/lib/security";
import { uploadMediaFile } from "@/lib/storage";
import { resolvePhotoLocationLabel } from "@/lib/reverse-geocode";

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
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File foto wajib diunggah" },
        { status: 400 }
      );
    }

    if (file.size > 6 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran foto maksimal 6MB setelah kompresi" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const verifiedImage = validateImageMagicBytes(buffer);
    if (!verifiedImage.ok) {
      return NextResponse.json({ error: verifiedImage.error }, { status: 400 });
    }

    const sourceRaw = String(formData.get("source") || "UPLOAD");
    const source: "LIVE_CAMERA" | "UPLOAD" =
      sourceRaw === "LIVE_CAMERA" ? "LIVE_CAMERA" : "UPLOAD";
    const caption = String(formData.get("caption") || "").trim() || null;
    const exifDevice = String(formData.get("exifDevice") || "").trim() || null;

    const latRaw = formData.get("latitude");
    const lngRaw = formData.get("longitude");
    const accRaw = formData.get("accuracyMeters");
    const capRaw = formData.get("capturedAt");

    const latitude =
      latRaw !== null && String(latRaw).trim() !== "" ? Number(latRaw) : null;
    const longitude =
      lngRaw !== null && String(lngRaw).trim() !== "" ? Number(lngRaw) : null;
    const accuracyMeters =
      accRaw !== null && String(accRaw).trim() !== "" ? Number(accRaw) : null;

    let capturedAt: Date | null = null;
    if (capRaw && String(capRaw).trim() !== "") {
      const parsed = new Date(String(capRaw));
      if (!Number.isNaN(parsed.getTime())) {
        capturedAt = parsed;
      }
    }

    const isNullIsland =
      latitude !== null &&
      longitude !== null &&
      Math.abs(latitude) < 0.0001 &&
      Math.abs(longitude) < 0.0001;

    const validLat =
      !isNullIsland &&
      latitude !== null &&
      !Number.isNaN(latitude) &&
      Math.abs(latitude) <= 90
        ? latitude
        : null;
    const validLng =
      !isNullIsland &&
      longitude !== null &&
      !Number.isNaN(longitude) &&
      Math.abs(longitude) <= 180
        ? longitude
        : null;

    const gpsStatus = evaluateGpsStatus({
      latitude: validLat,
      longitude: validLng,
      capturedAt,
      taskDate: lhp.taskDate,
    });

    const validAccuracy =
      accuracyMeters !== null && !Number.isNaN(accuracyMeters)
        ? accuracyMeters
        : null;

    // Upload media, reverse geocoding, dan cek urutan foto secara PARALEL agar tetap cepat
    const [uploaded, locationLabel, existingPhotos] = await Promise.all([
      uploadMediaFile(
        buffer,
        "lhp-photos",
        verifiedImage.contentType,
        verifiedImage.ext
      ),
      resolvePhotoLocationLabel(validLat, validLng, validAccuracy),
      db
        .select({ id: lhpPhotos.id })
        .from(lhpPhotos)
        .where(eq(lhpPhotos.lhpId, lhpId)),
    ]);

    const [created] = await db
      .insert(lhpPhotos)
      .values({
        lhpId,
        imageUrl: uploaded.url,
        storagePath: uploaded.storagePath,
        caption,
        source,
        latitude: validLat,
        longitude: validLng,
        accuracyMeters: validAccuracy,
        locationLabel,
        capturedAt,
        exifDevice,
        gpsStatus,
        sortOrder: existingPhotos.length,
      })
      .returning();

    return NextResponse.json({ photo: created }, { status: 201 });
  } catch (err) {
    console.error("Upload photo error:", err);
    return NextResponse.json(
      { error: "Gagal mengunggah foto dokumentasi" },
      { status: 500 }
    );
  }
}
