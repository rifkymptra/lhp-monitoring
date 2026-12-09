import fs from "node:fs/promises";
import path from "node:path";
import { isSafeStoragePath } from "@/lib/security";
import { readMediaFile } from "@/lib/storage";

export interface FetchedImage {
  buffer: Buffer;
  type: "jpg" | "png";
  dataUri: string;
  width: number;
  height: number;
}

const PUBLIC_ASSETS_ROOT = path.resolve(process.cwd(), "public", "assets");
const PUBLIC_UPLOADS_ROOT = path.resolve(process.cwd(), "public", "uploads");

function resolveSafePublicPath(
  root: string,
  relativePath: string
): string | null {
  const cleanRel = relativePath.replace(/^\/+/, "");
  const resolved = path.resolve(root, cleanRel);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

function isAllowedRemoteImageUrl(rawUrl: string): boolean {
  const supabaseBase = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  if (!supabaseBase) return false;
  try {
    const target = new URL(rawUrl);
    const allowed = new URL(supabaseBase);
    return target.origin === allowed.origin && target.protocol === "https:";
  } catch {
    return false;
  }
}

function parsePngDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 24) return null;
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) {
    return {
      width: buf.readUInt32BE(16),
      height: buf.readUInt32BE(20),
    };
  }
  return null;
}

function parseJpegDimensions(buf: Buffer): { width: number; height: number } | null {
  if (buf.length < 4 || buf[0] !== 0xff || buf[1] !== 0xd8) return null;
  let offset = 2;
  while (offset + 9 < buf.length) {
    if (buf[offset] !== 0xff) {
      offset++;
      continue;
    }
    const marker = buf[offset + 1];
    // SOF0..SOF3 markers
    if (
      marker === 0xc0 ||
      marker === 0xc1 ||
      marker === 0xc2 ||
      marker === 0xc3
    ) {
      const height = buf.readUInt16BE(offset + 5);
      const width = buf.readUInt16BE(offset + 7);
      return { width, height };
    }
    if (marker === 0xd9 || marker === 0xda) break;
    const length = buf.readUInt16BE(offset + 2);
    if (length < 2) break;
    offset += 2 + length;
  }
  return null;
}

export async function fetchImageForDocument(
  imageUrl: string
): Promise<FetchedImage | null> {
  try {
    let buffer: Buffer | null = null;

    if (imageUrl.startsWith("/api/media/")) {
      const storagePath = imageUrl.slice("/api/media/".length);
      if (!isSafeStoragePath(storagePath)) return null;
      buffer = await readMediaFile(storagePath);
    } else if (imageUrl.startsWith("/assets/")) {
      const fullPath = resolveSafePublicPath(
        PUBLIC_ASSETS_ROOT,
        imageUrl.slice("/assets/".length)
      );
      if (!fullPath) return null;
      buffer = await fs.readFile(fullPath);
    } else if (imageUrl.startsWith("/uploads/")) {
      const storagePath = imageUrl.slice("/uploads/".length);
      if (isSafeStoragePath(storagePath)) {
        buffer = await readMediaFile(storagePath);
      }
      if (!buffer) {
        const fullPath = resolveSafePublicPath(
          PUBLIC_UPLOADS_ROOT,
          storagePath
        );
        if (!fullPath) return null;
        buffer = await fs.readFile(fullPath);
      }
    } else if (imageUrl.startsWith("https://")) {
      // Defense-in-depth anti-SSRF: hanya izinkan fetch dari origin Supabase resmi
      if (!isAllowedRemoteImageUrl(imageUrl)) {
        console.warn("Blocked disallowed remote image URL:", imageUrl);
        return null;
      }
      const res = await fetch(imageUrl);
      if (!res.ok) return null;
      buffer = Buffer.from(await res.arrayBuffer());
    } else {
      return null;
    }

    if (!buffer) return null;

    const pngDim = parsePngDimensions(buffer);
    if (pngDim) {
      return {
        buffer,
        type: "png",
        dataUri: `data:image/png;base64,${buffer.toString("base64")}`,
        width: pngDim.width,
        height: pngDim.height,
      };
    }

    const isJpeg =
      buffer.length >= 3 &&
      buffer[0] === 0xff &&
      buffer[1] === 0xd8 &&
      buffer[2] === 0xff;
    if (isJpeg) {
      const jpgDim = parseJpegDimensions(buffer);
      return {
        buffer,
        type: "jpg",
        dataUri: `data:image/jpeg;base64,${buffer.toString("base64")}`,
        width: jpgDim?.width || 800,
        height: jpgDim?.height || 600,
      };
    }

    // Jika bukan PNG atau JPEG asli (misalnya WebP), hindari crash di @react-pdf/renderer
    console.warn("Format gambar bukan PNG/JPEG, dilewati untuk ekspor dokumen:", imageUrl);
    return null;
  } catch (err) {
    console.warn("Gagal membaca gambar untuk dokumen:", imageUrl, err);
    return null;
  }
}

export function fitDimensions(
  origWidth: number,
  origHeight: number,
  maxWidth: number,
  maxHeight: number
): { width: number; height: number } {
  const safeW = origWidth > 0 ? origWidth : 800;
  const safeH = origHeight > 0 ? origHeight : 600;
  const ratio = Math.min(maxWidth / safeW, maxHeight / safeH, 1);
  return {
    width: Math.round(safeW * ratio),
    height: Math.round(safeH * ratio),
  };
}
