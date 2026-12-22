"use client";

import type { ExtractedPhotoPayload } from "@/lib/photo-client";

const DB_NAME = "sipandu_offline_db";
const DB_VERSION = 1;
const STORE_NAME = "pending_field_photos";

export interface OfflineQueuedPhoto {
  id: string;
  blob: Blob;
  fileName: string;
  mimeType: string;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  capturedAt: string;
  exifDevice: string | null;
  createdAt: string;
}

function isIndexedDbAvailable(): boolean {
  return typeof window !== "undefined" && typeof window.indexedDB !== "undefined";
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!isIndexedDbAvailable()) {
      reject(new Error("IndexedDB tidak didukung di browser ini."));
      return;
    }
    const req = window.indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: "id" });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () =>
      reject(req.error || new Error("Gagal membuka penyimpanan offline."));
  });
}

export async function enqueueOfflinePhoto(
  payload: ExtractedPhotoPayload
): Promise<OfflineQueuedPhoto> {
  const db = await openOfflineDb();
  const id = `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const item: OfflineQueuedPhoto = {
    id,
    blob: payload.file,
    fileName: payload.file.name || `sipandu-offline-${Date.now()}.jpg`,
    mimeType: payload.file.type || "image/jpeg",
    latitude: payload.latitude,
    longitude: payload.longitude,
    accuracyMeters: payload.accuracyMeters,
    capturedAt: payload.capturedAt || new Date().toISOString(),
    exifDevice: payload.exifDevice || "Kamera Live SIPANDU (Offline)",
    createdAt: new Date().toISOString(),
  };

  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
  return item;
}

export async function listOfflinePhotos(): Promise<OfflineQueuedPhoto[]> {
  if (!isIndexedDbAvailable()) return [];
  try {
    const db = await openOfflineDb();
    const items = await new Promise<OfflineQueuedPhoto[]>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).getAll();
      req.onsuccess = () =>
        resolve((req.result as OfflineQueuedPhoto[]) || []);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return items.sort((a, b) => b.capturedAt.localeCompare(a.capturedAt));
  } catch {
    return [];
  }
}

export async function countOfflinePhotos(): Promise<number> {
  if (!isIndexedDbAvailable()) return 0;
  try {
    const db = await openOfflineDb();
    const count = await new Promise<number>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, "readonly");
      const req = tx.objectStore(STORE_NAME).count();
      req.onsuccess = () => resolve(req.result || 0);
      req.onerror = () => reject(req.error);
    });
    db.close();
    return count;
  } catch {
    return 0;
  }
}

export async function removeOfflinePhoto(id: string): Promise<void> {
  if (!isIndexedDbAvailable()) return;
  const db = await openOfflineDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_NAME, "readwrite");
    tx.objectStore(STORE_NAME).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
  db.close();
}

export async function syncOfflinePhotos(
  onProgress?: (done: number, total: number) => void
): Promise<{ synced: number; failed: number; unauthorized: boolean }> {
  const queue = await listOfflinePhotos();
  if (queue.length === 0) {
    return { synced: 0, failed: 0, unauthorized: false };
  }

  let synced = 0;
  let failed = 0;
  let unauthorized = false;

  for (let i = 0; i < queue.length; i++) {
    const item = queue[i];
    try {
      const file = new File([item.blob], item.fileName, {
        type: item.mimeType || "image/jpeg",
      });
      const fd = new FormData();
      fd.append("file", file);
      if (item.latitude !== null) fd.append("latitude", String(item.latitude));
      if (item.longitude !== null)
        fd.append("longitude", String(item.longitude));
      if (item.accuracyMeters !== null)
        fd.append("accuracyMeters", String(item.accuracyMeters));
      if (item.capturedAt) fd.append("capturedAt", item.capturedAt);
      if (item.exifDevice) fd.append("exifDevice", item.exifDevice);

      const res = await fetch("/api/field-photos", {
        method: "POST",
        body: fd,
      });

      if (res.status === 401) {
        unauthorized = true;
        failed += queue.length - i;
        break;
      }

      if (res.ok) {
        await removeOfflinePhoto(item.id);
        synced++;
      } else {
        failed++;
      }
    } catch {
      // Koneksi masih terputus — hentikan loop agar tidak spam retry
      failed += queue.length - i;
      break;
    }

    onProgress?.(i + 1, queue.length);
  }

  return { synced, failed, unauthorized };
}
