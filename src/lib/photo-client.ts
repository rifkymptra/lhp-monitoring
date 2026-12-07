"use client";

import exifr from "exifr";

export interface LiveGpsResult {
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  error?: string;
}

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
  gpsDiagnostic?: string;
}

/**
 * Mengambil koordinat GPS HP saat ini dengan pesan diagnostik yang jelas
 * jika izin ditolak, GPS mati, atau halaman dibuka lewat HTTP (bukan HTTPS).
 */
export function getLiveBrowserGps(timeoutMs = 12000): Promise<LiveGpsResult> {
  return new Promise((resolve) => {
    if (typeof window === "undefined" || typeof navigator === "undefined") {
      resolve({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: "Browser tidak mendukung GPS.",
      });
      return;
    }

    if (!window.isSecureContext) {
      resolve({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error:
          "GPS membutuhkan koneksi HTTPS (misal Vercel atau Dev Tunnel HTTPS, bukan http://IP-lokal).",
      });
      return;
    }

    if (!navigator.geolocation) {
      resolve({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: "Perangkat/browser tidak mendukung Geolocation API.",
      });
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
      (err) => {
        let msg = "Gagal mendapatkan lokasi GPS.";
        if (err.code === err.PERMISSION_DENIED) {
          msg =
            "Izin lokasi ditolak browser. Aktifkan izin Lokasi untuk situs ini di pengaturan browser HP.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = "Sinyal GPS tidak tersedia. Pastikan GPS / Lokasi HP aktif.";
        } else if (err.code === err.TIMEOUT) {
          msg =
            "Waktu pencarian GPS habis (coba di area lebih terbuka / pastikan GPS aktif).";
        }
        resolve({
          latitude: null,
          longitude: null,
          accuracyMeters: null,
          error: msg,
        });
      },
      {
        enableHighAccuracy: true,
        timeout: timeoutMs,
        maximumAge: 20000,
      }
    );
  });
}

function isValidRealCoordinate(
  lat: number | null | undefined,
  lng: number | null | undefined
): boolean {
  if (
    typeof lat !== "number" ||
    typeof lng !== "number" ||
    Number.isNaN(lat) ||
    Number.isNaN(lng) ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lng)
  ) {
    return false;
  }
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180) return false;
  // Tolak Null Island (0, 0) yang sering ditulis kamera/Android saat GPS kosong/di-redact
  if (Math.abs(lat) < 0.0001 && Math.abs(lng) < 0.0001) return false;
  return true;
}

function dmsToDecimal(
  dms: unknown,
  ref: unknown
): number | null {
  if (typeof dms === "number" && !Number.isNaN(dms)) {
    const sign = ref === "S" || ref === "W" ? -1 : 1;
    return Math.abs(dms) * sign;
  }
  if (Array.isArray(dms) && dms.length >= 2) {
    const deg = Number(dms[0]) || 0;
    const min = Number(dms[1]) || 0;
    const sec = Number(dms[2]) || 0;
    let val = deg + min / 60 + sec / 3600;
    if (ref === "S" || ref === "W") val = -Math.abs(val);
    return Number.isNaN(val) ? null : val;
  }
  return null;
}

/**
 * Kompres & resize gambar via HTML5 Canvas ke JPEG (max 1400px, quality 0.78)
 * Catatan: Panggil SETELAH ekstrak EXIF agar metadata GPS tidak hilang sebelum dibaca!
 */
export async function compressImageInBrowser(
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
 * 1. Baca seluruh ArrayBuffer sekali agar stabil di mobile browser
 * 2. Ekstrak EXIF GPS (termasuk fallback DMS & XMP), DateTimeOriginal, dan Device
 * 3. Jika mode LIVE_CAMERA, gunakan koordinat Live GPS HP jika tersedia
 * 4. Kompres gambar otomatis (~150-250KB) agar hemat kuota Supabase Storage
 */
export async function processPhotoBeforeUpload(
  rawFile: File,
  source: "LIVE_CAMERA" | "UPLOAD",
  liveGps?: LiveGpsResult | null
): Promise<ExtractedPhotoPayload> {
  let latitude: number | null = null;
  let longitude: number | null = null;
  let accuracyMeters: number | null = null;
  let capturedAt: string | null = null;
  let exifDevice: string | null = null;
  let gpsDiagnostic: string | undefined;
  let hadZeroGps = false;

  // 1. Baca file ke ArrayBuffer sekali agar pembacaan EXIF konsisten di mobile Chrome/Safari
  try {
    const buffer = await rawFile.arrayBuffer();

    const parsed = await exifr
      .parse(buffer, {
        gps: true,
        tiff: true,
        exif: true,
        xmp: true,
        translateValues: true,
      })
      .catch(() => null);

    if (parsed) {
      if (isValidRealCoordinate(parsed.latitude, parsed.longitude)) {
        latitude = parsed.latitude;
        longitude = parsed.longitude;
      } else if (
        (typeof parsed.latitude === "number" &&
          typeof parsed.longitude === "number" &&
          (Number.isNaN(parsed.latitude) ||
            (Math.abs(parsed.latitude) < 0.0001 &&
              Math.abs(parsed.longitude) < 0.0001))) ||
        Array.isArray(parsed.GPSLatitude)
      ) {
        // Coba konversi manual DMS jika bukan NaN
        if (parsed.GPSLatitude && parsed.GPSLongitude) {
          const lat = dmsToDecimal(parsed.GPSLatitude, parsed.GPSLatitudeRef);
          const lng = dmsToDecimal(parsed.GPSLongitude, parsed.GPSLongitudeRef);
          if (isValidRealCoordinate(lat, lng)) {
            latitude = lat;
            longitude = lng;
          } else {
            hadZeroGps = true;
          }
        } else {
          hadZeroGps = true;
        }
      }

      const dt =
        parsed.DateTimeOriginal || parsed.CreateDate || parsed.ModifyDate;
      if (dt instanceof Date && !Number.isNaN(dt.getTime())) {
        capturedAt = dt.toISOString();
      }

      const deviceParts = [parsed.Make, parsed.Model]
        .filter((s) => typeof s === "string" && s.trim().length > 0)
        .map((s) => s.trim());
      if (deviceParts.length > 0) {
        exifDevice = deviceParts.join(" ");
      }
    }

    // Fallback kedua khusus exifr.gps()
    if (latitude === null || longitude === null) {
      const gpsOnly = await exifr.gps(buffer).catch(() => null);
      if (
        gpsOnly &&
        isValidRealCoordinate(gpsOnly.latitude, gpsOnly.longitude)
      ) {
        latitude = gpsOnly.latitude;
        longitude = gpsOnly.longitude;
      }
    }
  } catch {
    // Abaikan jika file tidak memiliki EXIF (misal dari WA/screenshot)
  }

  // 2. Jika mode Live Camera, prioritaskan koordinat GPS real-time browser
  if (source === "LIVE_CAMERA") {
    if (
      liveGps &&
      isValidRealCoordinate(liveGps.latitude, liveGps.longitude)
    ) {
      latitude = liveGps.latitude;
      longitude = liveGps.longitude;
      accuracyMeters = liveGps.accuracyMeters;
    } else if (liveGps?.error && latitude === null) {
      gpsDiagnostic = liveGps.error;
    }
    if (!capturedAt) {
      capturedAt = new Date().toISOString();
    }
    if (!exifDevice) {
      exifDevice = "Kamera Langsung (Live GPS)";
    }
  } else if (latitude === null && (hadZeroGps || capturedAt || exifDevice)) {
    gpsDiagnostic = hadZeroGps
      ? "Tag GPS pada file foto ini sudah dinolkan (0/0) oleh sistem privasi Android / fitur Share (Xiaomi/Galeri). Gunakan tombol 'Ambil Foto Langsung' saat di lapangan agar koordinat GPS selalu terkunci, atau pindahkan file asli dari HP via kabel USB ke laptop."
      : "Metadata waktu & HP terbaca, tetapi GPS kosong. Kemungkinan 'Tag Lokasi' di Kamera HP sedang mati saat foto diambil, atau sistem Android menghapus GPS EXIF.";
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
    gpsDiagnostic,
  };
}
