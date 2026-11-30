import { createClient } from "@supabase/supabase-js";
import fs from "node:fs/promises";
import path from "node:path";
import crypto from "node:crypto";

/**
 * Storage Abstraction Layer
 * - STORAGE_PROVIDER="supabase": simpan ke Supabase Storage (gratis sekarang di Vercel)
 * - STORAGE_PROVIDER="local": simpan ke public/uploads (siap pakai untuk VPS 2027 atau dev lokal!)
 */

export interface UploadResult {
  url: string;
  storagePath: string;
}

function getStorageProvider(): "supabase" | "local" {
  const provider = (process.env.STORAGE_PROVIDER || "local").toLowerCase();
  return provider === "supabase" ? "supabase" : "local";
}

function getSupabaseAdmin() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !serviceKey) {
    throw new Error(
      "NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SERVICE_ROLE_KEY wajib diisi saat STORAGE_PROVIDER=supabase"
    );
  }
  return createClient(url, serviceKey, {
    auth: { persistSession: false },
  });
}

export async function uploadMediaFile(
  buffer: Buffer,
  folder: "lhp-photos" | "signatures",
  contentType: string,
  ext: string
): Promise<UploadResult> {
  const safeExt = ext.replace(/[^a-z0-9]/gi, "").toLowerCase() || "jpg";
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

    const { data } = supabase.storage.from(bucket).getPublicUrl(storagePath);
    return {
      url: data.publicUrl,
      storagePath,
    };
  }

  // Local storage fallback (ideal for local dev & VPS 2027)
  const uploadDir = path.join(process.cwd(), "public", "uploads", folder);
  await fs.mkdir(uploadDir, { recursive: true });
  const fullPath = path.join(uploadDir, fileName);
  await fs.writeFile(fullPath, buffer);

  return {
    url: `/uploads/${storagePath}`,
    storagePath,
  };
}

export async function deleteMediaFile(storagePath: string | null | undefined) {
  if (!storagePath) return;

  try {
    if (getStorageProvider() === "supabase") {
      const bucket = process.env.SUPABASE_STORAGE_BUCKET || "sipandu-media";
      const supabase = getSupabaseAdmin();
      await supabase.storage.from(bucket).remove([storagePath]);
      return;
    }

    const fullPath = path.join(process.cwd(), "public", "uploads", storagePath);
    await fs.unlink(fullPath).catch(() => {});
  } catch (err) {
    console.warn("Gagal menghapus media lama:", err);
  }
}
