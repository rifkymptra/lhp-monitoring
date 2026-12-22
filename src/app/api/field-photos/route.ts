import { NextResponse } from "next/server";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import { db } from "@/db";
import { fieldPhotos, lhps } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { validateImageMagicBytes } from "@/lib/security";
import { uploadMediaFile } from "@/lib/storage";
import { resolvePhotoLocationLabel } from "@/lib/reverse-geocode";

export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  if (searchParams.get("summaryOnly") === "1") {
    const [row] = await db
      .select({ unusedCount: sql<number>`count(*)::int` })
      .from(fieldPhotos)
      .where(
        and(
          eq(fieldPhotos.userId, currentUser.id),
          isNull(fieldPhotos.usedInLhpId)
        )
      );
    return NextResponse.json({ unusedCount: row?.unusedCount ?? 0 });
  }

  const rows = await db
    .select({
      id: fieldPhotos.id,
      imageUrl: fieldPhotos.imageUrl,
      storagePath: fieldPhotos.storagePath,
      note: fieldPhotos.note,
      latitude: fieldPhotos.latitude,
      longitude: fieldPhotos.longitude,
      accuracyMeters: fieldPhotos.accuracyMeters,
      locationLabel: fieldPhotos.locationLabel,
      capturedAt: fieldPhotos.capturedAt,
      exifDevice: fieldPhotos.exifDevice,
      usedInLhpId: fieldPhotos.usedInLhpId,
      usedLhpDestination: lhps.destination,
      usedLhpDate: lhps.taskDate,
      createdAt: fieldPhotos.createdAt,
    })
    .from(fieldPhotos)
    .leftJoin(lhps, eq(fieldPhotos.usedInLhpId, lhps.id))
    .where(eq(fieldPhotos.userId, currentUser.id))
    .orderBy(desc(fieldPhotos.capturedAt), desc(fieldPhotos.createdAt));

  return NextResponse.json({ photos: rows });
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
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

    const note = String(formData.get("note") || "").trim().slice(0, 255) || null;
    const exifDevice =
      String(formData.get("exifDevice") || "").trim().slice(0, 150) ||
      "Kamera Live SIPANDU";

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

    let capturedAt = new Date();
    if (capRaw && String(capRaw).trim() !== "") {
      const parsed = new Date(String(capRaw));
      if (!Number.isNaN(parsed.getTime())) {
        capturedAt = parsed;
      }
    }

    const validAccuracy =
      accuracyMeters !== null && !Number.isNaN(accuracyMeters)
        ? accuracyMeters
        : null;

    // Jalankan upload storage & reverse geocoding secara PARALEL agar tidak menambah waktu tunggu
    const [uploaded, locationLabel] = await Promise.all([
      uploadMediaFile(
        buffer,
        "lhp-photos",
        verifiedImage.contentType,
        verifiedImage.ext
      ),
      resolvePhotoLocationLabel(validLat, validLng, validAccuracy),
    ]);

    const [created] = await db
      .insert(fieldPhotos)
      .values({
        userId: currentUser.id,
        imageUrl: uploaded.url,
        storagePath: uploaded.storagePath,
        note,
        latitude: validLat,
        longitude: validLng,
        accuracyMeters: validAccuracy,
        locationLabel,
        capturedAt,
        exifDevice,
      })
      .returning();

    return NextResponse.json({ photo: created }, { status: 201 });
  } catch (err) {
    console.error("Upload field photo error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan foto ke Bank Foto Lapangan" },
      { status: 500 }
    );
  }
}
