import { createClient } from "@supabase/supabase-js";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";
import { isSafeStoragePath } from "@/lib/security";

/**
 * Storage Abstraction Layer
 * - STORAGE_PROVIDER="supabase": simpan ke Supabase Storage (kompatibel bucket privat & publik)
 * - STORAGE_PROVIDER="local": simpan ke folder privat storage/uploads (di luar public/)
 * Seluruh URL publik diarahkan ke proxy terautentikasi /api/media/<storagePath>.
 */

export interface UploadResult {
  url: string;
  storagePath: string;
}

const PRIVATE_UPLOAD_ROOT = path.resolve(process.cwd(), "storage", "uploads");
const LEGACY_PUBLIC_UPLOAD_ROOT = path.resolve(
  process.cwd(),
  "public",
  "uploads"
);

function getStorageProvider(): "supabase" | "local" {
  const provider = (process.env.STORAGE_PROVIDER || "local").toLowerCase();
  return provider === "supabase" ? "supabase" : "local";
}

const globalForStorage = globalThis as unknown as {
  supabaseAdmin?: ReturnType<typeof createClient>;
};

function getSupabaseAdmin() {
  if (!globalForStorage.supabaseAdmin) {
    const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!url || !serviceKey) {
      throw new Error(
        "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi saat STORAGE_PROVIDER=supabase"
      );
    }
    globalForStorage.supabaseAdmin = createClient(url, serviceKey, {
      auth: { persistSession: false },
    });
  }
  return globalForStorage.supabaseAdmin;
}

function resolveInsideRoot(root: string, relativePath: string): string | null {
  const resolved = path.resolve(root, relativePath);
  if (!resolved.startsWith(root + path.sep)) {
    return null;
  }
  return resolved;
}

export async function uploadMediaFile(
  buffer: Buffer,
  folder: "lhp-photos" | "signatures",
  contentType: "image/jpeg" | "image/png",
  ext: "jpg" | "png"
): Promise<UploadResult> {
  const safeExt = ext === "png" ? "png" : "jpg";
  const fileName = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}.${safeExt}`;
  const storagePath = `${folder}/${fileName}`;

  if (getStorageProvider() === "supabase") {
    const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sipandu-media";
    const supabase = getSupabaseAdmin();

    const { error } = await supabase.storage
      .from(bucket)
      .upload(storagePath, buffer, {
        contentType,
        upsert: false,
      });

    if (error) {
      throw new Error(`Gagal upload ke Supabase Storage: ${error.message}`);
    }

    return {
      url: `/api/media/${storagePath}`,
      storagePath,
    };
  }

  // Local private storage (di luar public/, dilayani khusus lewat /api/media/)
  const uploadDir = path.join(PRIVATE_UPLOAD_ROOT, folder);
  await fs.mkdir(uploadDir, { recursive: true });
  const fullPath = resolveInsideRoot(PRIVATE_UPLOAD_ROOT, storagePath);
  if (!fullPath) {
    throw new Error("Path penyimpanan tidak valid");
  }
  await fs.writeFile(fullPath, buffer);

  return {
    url: `/api/media/${storagePath}`,
    storagePath,
  };
}

export async function readMediaFile(
  storagePath: string
): Promise<Buffer | null> {
  if (!isSafeStoragePath(storagePath)) return null;

  try {
    if (getStorageProvider() === "supabase") {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sipandu-media";
      const supabase = getSupabaseAdmin();
      const { data, error } = await supabase.storage
        .from(bucket)
        .download(storagePath);
      if (error || !data) return null;
      return Buffer.from(await data.arrayBuffer());
    }

    const privatePath = resolveInsideRoot(PRIVATE_UPLOAD_ROOT, storagePath);
    if (privatePath) {
      try {
        return await fs.readFile(privatePath);
      } catch {
        // Fallback ke folder legacy public/uploads untuk file sebelum migrasi
      }
    }

    const legacyPath = resolveInsideRoot(LEGACY_PUBLIC_UPLOAD_ROOT, storagePath);
    if (legacyPath) {
      return await fs.readFile(legacyPath);
    }

    return null;
  } catch {
    return null;
  }
}

export async function deleteMediaFile(storagePath: string | null | undefined) {
  if (!isSafeStoragePath(storagePath)) return;

  try {
    if (getStorageProvider() === "supabase") {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sipandu-media";
      const supabase = getSupabaseAdmin();
      await supabase.storage.from(bucket).remove([storagePath]);
      return;
    }

    const privatePath = resolveInsideRoot(PRIVATE_UPLOAD_ROOT, storagePath);
    if (privatePath) {
      await fs.unlink(privatePath).catch(() => {});
    }
    const legacyPath = resolveInsideRoot(LEGACY_PUBLIC_UPLOAD_ROOT, storagePath);
    if (legacyPath) {
      await fs.unlink(legacyPath).catch(() => {});
    }
  } catch (err) {
    console.warn("Gagal menghapus media lama:", err);
  }
}
