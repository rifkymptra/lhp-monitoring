"use client";

import exifr from "exifr";

export interface ExtractedPhotoPayload {
  file: File;
  source: "LIVE_CAMERA" | "UPLOAD";
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  capturedAt: string | null;
  exifDevice: string | null;
  originalSizeKb: number;
  compressedSizeKb: number;
}

/**
 * Mengambil koordinat GPS HP saat ini (untuk tombol Ambil Foto Langsung di lapangan)
 */
export function getLiveBrowserGps(timeoutMs = 12000): Promise<{
  latitude: number;
  longitude: number;
  accuracyMeters: number;
} | null> {
  return new Promise((resolve) => {
    if (typeof navigator === "undefined" || !navigator.geolocation) {
      resolve(null);
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        resolve({
          latitude: pos.coords.latitude,
          longitude: pos.coords.longitude,
          accuracyMeters: Math.round(pos.coords.accuracy),
        });
      },
      () => resolve(null),
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 15000,
      }
    );
  });
}

/**
 * Kompres & resize gambar via HTML5 Canvas ke JPEG (max 1400px, quality 0.78)
 * Catatan: Panggil SETELAH ekstrak EXIF agar metadata GPS tidak hilang sebelum dibaca!
 */
async function compressImageInBrowser(
  file: File,
  maxDimension = 1400,
  quality = 0.78
): Promise<File> {
  return new Promise((resolve) => {
    const img = new Image();
    const objectUrl = URL.createObjectURL(file);

    img.onload = () => {
      URL.revokeObjectURL(objectUrl);
      let { width, height } = img;
      if (width > maxDimension || height > maxDimension) {
        if (width >= height) {
          height = Math.round((height * maxDimension) / width);
          width = maxDimension;
        } else {
          width = Math.round((width * maxDimension) / height);
          height = maxDimension;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }

      ctx.fillStyle = "#ffffff";
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      canvas.toBlob(
        (blob) => {
          if (!blob) {
            resolve(file);
            return;
          }
          const baseName = file.name.replace(/\.[^.]+$/, "");
          resolve(
            new File([blob], `${baseName}.jpg`, {
              type: "image/jpeg",
              lastModified: Date.now(),
            })
          );
        },
        "image/jpeg",
        quality
      );
    };

    img.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve(file);
    };

    img.src = objectUrl;
  });
}

/**
 * Pipeline Foto SIPANDU:
 * 1. Ekstrak EXIF GPS, DateTimeOriginal, dan Device dari file asli
 * 2. Jika mode LIVE_CAMERA dan EXIF GPS kosong, gabungkan dengan Live GPS browser
 * 3. Kompres gambar otomatis (~150-250KB) agar hemat kuota Supabase Storage
 */
export async function processPhotoBeforeUpload(
  rawFile: File,
  source: "LIVE_CAMERA" | "UPLOAD",
  liveGps?: { latitude: number; longitude: number; accuracyMeters: number } | null
): Promise<ExtractedPhotoPayload> {
  let latitude: number | null = null;
  let longitude: number | null = null;
  let accuracyMeters: number | null = null;
  let capturedAt: string | null = null;
  let exifDevice: string | null = null;

  // 1. Baca EXIF terlebih dahulu sebelum kompresi menghapusnya
  try {
    const [gps, meta] = await Promise.all([
      exifr.gps(rawFile).catch(() => null),
      exifr
        .parse(rawFile, ["DateTimeOriginal", "CreateDate", "Make", "Model"])
        .catch(() => null),
    ]);

    if (
      gps &&
      typeof gps.latitude === "number" &&
      typeof gps.longitude === "number" &&
      !Number.isNaN(gps.latitude) &&
      !Number.isNaN(gps.longitude)
    ) {
      latitude = gps.latitude;
      longitude = gps.longitude;
    }

    const dt = meta?.DateTimeOriginal || meta?.CreateDate;
    if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
      capturedAt = dt.toISOString();
    }

    const deviceParts = [meta?.Make, meta?.Model]
      .filter((s) => typeof s === "string" && s.trim().length > 0)
      .map((s) => s.trim());
    if (deviceParts.length > 0) {
      exifDevice = deviceParts.join(" ");
    }
  } catch {
    // Abaikan jika file tidak memiliki EXIF (misal dari WA/screenshot)
  }

  // 2. Jika mode Live Camera, prioritaskan koordinat GPS real-time browser jika ada
  if (source === "LIVE_CAMERA") {
    if (liveGps) {
      latitude = liveGps.latitude;
      longitude = liveGps.longitude;
      accuracyMeters = liveGps.accuracyMeters;
    }
    if (!capturedAt) {
      capturedAt = new Date().toISOString();
    }
    if (!exifDevice) {
      exifDevice = "Kamera Langsung (Live GPS)";
    }
  }

  // 3. Kompres foto di browser
  const compressedFile = await compressImageInBrowser(rawFile);

  return {
    file: compressedFile,
    source,
    latitude,
    longitude,
    accuracyMeters,
    capturedAt,
    exifDevice,
    originalSizeKb: Math.round(rawFile.size / 1024),
    compressedSizeKb: Math.round(compressedFile.size / 1024),
  };
}
