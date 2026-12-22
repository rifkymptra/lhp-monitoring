/**
 * Utilitas format label lokasi & waktu dokumentasi foto LHP (aman untuk client & server).
 *
 * Contoh hasil cetak di bawah foto:
 *   "Desa Cintakarya, Kecamatan Samarang. 11.15 WIB, 22-12-26"
 *   "Kelurahan Sukagalih, Kecamatan Tarogong Kidul. 09.30 WIB, 22-12-26"
 *   "11.15 WIB, 22-12-26" (jika tanpa GPS valid atau akurasi > 500m)
 */

export const MAX_ACCURATE_GPS_METERS = 500;

export type GpsAccuracyTier = "good" | "fair" | "weak" | "poor" | "unknown";

export function getGpsAccuracyTier(
  accuracyMeters: number | null | undefined
): GpsAccuracyTier {
  if (
    typeof accuracyMeters !== "number" ||
    Number.isNaN(accuracyMeters) ||
    !Number.isFinite(accuracyMeters)
  ) {
    return "unknown";
  }
  if (accuracyMeters <= 50) return "good";
  if (accuracyMeters <= 250) return "fair";
  if (accuracyMeters <= MAX_ACCURATE_GPS_METERS) return "weak";
  return "poor";
}

export function isGpsAccurateForLabel(
  accuracyMeters: number | null | undefined
): boolean {
  if (
    accuracyMeters === null ||
    accuracyMeters === undefined ||
    Number.isNaN(accuracyMeters)
  ) {
    // Foto EXIF asli dari kamera biasanya tidak menyertakan accuracyMeters
    return true;
  }
  return accuracyMeters <= MAX_ACCURATE_GPS_METERS;
}

/**
 * Format waktu strictly ke WIB (UTC+7): "11.15 WIB, 22-12-26"
 * Konsisten baik di browser pengguna maupun serverless Vercel (UTC).
 */
export function formatPhotoWibTime(
  capturedAt: string | Date | null | undefined
): string | null {
  if (!capturedAt) return null;
  const dt = typeof capturedAt === "string" ? new Date(capturedAt) : capturedAt;
  if (Number.isNaN(dt.getTime())) return null;

  const wib = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
  const hh = String(wib.getUTCHours()).padStart(2, "0");
  const mm = String(wib.getUTCMinutes()).padStart(2, "0");
  const dd = String(wib.getUTCDate()).padStart(2, "0");
  const mo = String(wib.getUTCMonth() + 1).padStart(2, "0");
  const yy = String(wib.getUTCFullYear()).slice(-2);

  return `${hh}.${mm} WIB, ${dd}-${mo}-${yy}`;
}

/**
 * Menggabungkan nama wilayah resmi (jika ada) dan waktu pengambilan foto
 * menjadi teks standar untuk dicetak di bawah foto pada LHP PDF/Word & UI.
 */
export function formatPhotoStamp(
  locationLabel: string | null | undefined,
  capturedAt: string | Date | null | undefined
): string | null {
  const cleanLoc = (locationLabel || "").trim().replace(/\.+$/, "");
  const timePart = formatPhotoWibTime(capturedAt);

  if (cleanLoc && timePart) {
    return `${cleanLoc}. ${timePart}`;
  }
  if (cleanLoc) return cleanLoc;
  if (timePart) return timePart;
  return null;
}
