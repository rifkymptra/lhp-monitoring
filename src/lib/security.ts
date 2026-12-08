export const UUID_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isValidUuid(value: string | null | undefined): value is string {
  return typeof value === "string" && UUID_REGEX.test(value);
}

export const SAFE_STORAGE_PATH_REGEX =
  /^(lhp-photos|signatures)\/[a-zA-Z0-9._-]+$/;

export function isSafeStoragePath(
  storagePath: string | null | undefined
): storagePath is string {
  if (!storagePath || storagePath.includes("..")) return false;
  return SAFE_STORAGE_PATH_REGEX.test(storagePath);
}

export type VerifiedImageInfo =
  | {
      ok: true;
      contentType: "image/jpeg" | "image/png" | "image/webp";
      ext: "jpg" | "png" | "webp";
    }
  | {
      ok: false;
      error: string;
    };

/**
 * Validasi file gambar berdasarkan magic bytes (header biner asli),
 * bukan hanya bergantung pada MIME type kiriman browser.
 * Mencegah upload SVG (XSS) atau file berbahaya berkedok gambar.
 */
export function validateImageMagicBytes(buffer: Buffer): VerifiedImageInfo {
  if (!buffer || buffer.length < 12) {
    return { ok: false, error: "File gambar rusak atau kosong" };
  }

  // JPEG: FF D8 FF
  if (buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { ok: true, contentType: "image/jpeg", ext: "jpg" };
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    return { ok: true, contentType: "image/png", ext: "png" };
  }

  // WebP: RIFF....WEBP
  if (
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46 &&
    buffer[8] === 0x57 &&
    buffer[9] === 0x45 &&
    buffer[10] === 0x42 &&
    buffer[11] === 0x50
  ) {
    return { ok: true, contentType: "image/webp", ext: "webp" };
  }

  return {
    ok: false,
    error: "Format gambar tidak didukung. Hanya file asli JPG, PNG, atau WebP yang diperbolehkan.",
  };
}

export function getClientIp(req: Request): string | null {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    return forwarded.split(",")[0]?.trim().slice(0, 64) || null;
  }
  const realIp = req.headers.get("x-real-ip");
  return realIp ? realIp.trim().slice(0, 64) : null;
}
