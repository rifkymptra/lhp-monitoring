"use client";

import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  AlertTriangle,
  Camera,
  Check,
  CheckCircle2,
  CloudUpload,
  FilePlus2,
  Images,
  Loader2,
  MapPin,
  Trash2,
  WifiOff,
} from "lucide-react";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
} from "@/lib/photo-client";
import {
  enqueueOfflinePhoto,
  listOfflinePhotos,
  removeOfflinePhoto,
  syncOfflinePhotos,
  type OfflineQueuedPhoto,
} from "@/lib/offline-photo-queue";
import {
  formatPhotoStamp,
  isGpsAccurateForLabel,
  MAX_ACCURATE_GPS_METERS,
} from "@/lib/photo-stamp";
import { formatIndonesianDateTime } from "@/lib/utils";

interface FieldPhotoItem {
  id: string;
  imageUrl: string;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  locationLabel?: string | null;
  capturedAt: string;
  exifDevice: string | null;
  usedInLhpId: string | null;
  usedLhpDestination: string | null;
  usedLhpDate: string | null;
}

function getWibDateString(isoDate: string): string {
  const dt = new Date(isoDate);
  if (Number.isNaN(dt.getTime())) return "";
  const wib = new Date(dt.getTime() + 7 * 60 * 60 * 1000);
  return wib.toISOString().slice(0, 10);
}

function OfflinePhotoThumb({ blob }: { blob: Blob }) {
  const url = useMemo(() => URL.createObjectURL(blob), [blob]);
  useEffect(() => {
    return () => URL.revokeObjectURL(url);
  }, [url]);
  return (
    <img
      src={url}
      alt="Foto antrean offline"
      className="w-16 h-16 rounded-xl object-cover shrink-0 bg-slate-200 border border-amber-200"
    />
  );
}

function BankFotoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const toast = useToast();
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);

  const [photos, setPhotos] = useState<FieldPhotoItem[]>([]);
  const [offlineQueue, setOfflineQueue] = useState<OfflineQueuedPhoto[]>([]);
  const [isOffline, setIsOffline] = useState(false);
  const [syncingOffline, setSyncingOffline] = useState(false);

  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [filter, setFilter] = useState<"ALL" | "UNUSED" | "USED">("ALL");
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [cameraOpen, setCameraOpen] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [confirmDeletePhoto, setConfirmDeletePhoto] =
    useState<FieldPhotoItem | null>(null);
  const [deleting, setDeleting] = useState(false);

  const refreshOfflineQueue = useCallback(async () => {
    const queued = await listOfflinePhotos();
    setOfflineQueue(queued);
  }, []);

  const loadPhotos = useCallback(async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/field-photos");
      if (res.ok) {
        const data = await res.json();
        setPhotos(data.photos || []);
      }
    } catch {
      // Sedang offline — tetap tampilkan antrean offline
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPhotos();
    refreshOfflineQueue();
  }, [loadPhotos, refreshOfflineQueue]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const handleOnline = () => {
      setIsOffline(false);
      refreshOfflineQueue().then(() => {
        listOfflinePhotos().then((q) => {
          if (q.length > 0) {
            toast.info(
              "Sinyal internet kembali!",
              `${q.length} foto offline siap disinkronkan ke Bank Foto.`
            );
          }
        });
      });
    };
    const handleOffline = () => setIsOffline(true);

    setIsOffline(!navigator.onLine);
    window.addEventListener("online", handleOnline);
    window.addEventListener("offline", handleOffline);
    return () => {
      window.removeEventListener("online", handleOnline);
      window.removeEventListener("offline", handleOffline);
    };
  }, [refreshOfflineQueue, toast]);

  useEffect(() => {
    if (searchParams?.get("capture") === "1") {
      setCameraOpen(true);
    }
  }, [searchParams]);

  async function saveLocallyOffline(payload: ExtractedPhotoPayload) {
    await enqueueOfflinePhoto(payload);
    await refreshOfflineQueue();
    setNotice(
      "Sinyal sedang terputus — foto & koordinat GPS asli disimpan aman di HP Anda. Klik Sinkronkan saat sinyal kembali."
    );
    toast.info(
      "Disimpan ke Antrean Offline",
      "Foto & koordinat GPS aman di HP. Sinkronkan 1 klik saat sinyal kembali."
    );
  }

  async function saveToBank(payload: ExtractedPhotoPayload) {
    setUploading(true);
    setError("");
    setNotice("");
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await saveLocallyOffline(payload);
        return;
      }

      const fd = new FormData();
      fd.append("file", payload.file);
      if (payload.latitude !== null) fd.append("latitude", String(payload.latitude));
      if (payload.longitude !== null)
        fd.append("longitude", String(payload.longitude));
      if (payload.accuracyMeters !== null)
        fd.append("accuracyMeters", String(payload.accuracyMeters));
      if (payload.capturedAt) fd.append("capturedAt", payload.capturedAt);
      if (payload.exifDevice) fd.append("exifDevice", payload.exifDevice);

      const res = await fetch("/api/field-photos", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal menyimpan foto ke Bank Foto";
        setError(msg);
        toast.error("Gagal menyimpan foto", msg);
        return;
      }

      const detectedLoc = data.photo?.locationLabel as string | null | undefined;
      setNotice(
        detectedLoc
          ? `Foto berhasil tersimpan! Lokasi terdeteksi: ${detectedLoc}.`
          : "Foto berhasil tersimpan ke Bank Foto Lapangan!"
      );
      toast.success(
        "Foto tersimpan di Bank Foto!",
        detectedLoc
          ? `Lokasi: ${detectedLoc}`
          : "Anda dapat melampirkannya ke LHP kapan saja."
      );
      await loadPhotos();
    } catch {
      // Koneksi mendadak putus saat upload -> amankan ke IndexedDB offline queue
      await saveLocallyOffline(payload);
    } finally {
      setUploading(false);
    }
  }

  async function handleSyncOfflineQueue() {
    if (syncingOffline || offlineQueue.length === 0) return;
    if (typeof navigator !== "undefined" && !navigator.onLine) {
      toast.error(
        "Masih offline",
        "Pastikan data seluler atau Wi-Fi sudah aktif sebelum menyinkronkan."
      );
      return;
    }

    setSyncingOffline(true);
    setError("");
    try {
      const result = await syncOfflinePhotos();
      await refreshOfflineQueue();
      if (result.synced > 0) {
        await loadPhotos();
        toast.success(
          `${result.synced} foto offline tersinkronkan!`,
          "Nama desa, kecamatan, dan waktu foto sudah diproses otomatis."
        );
      }
      if (result.unauthorized) {
        toast.error(
          "Sesi login berakhir",
          "Silakan masuk kembali lalu lanjutkan sinkronisasi foto offline."
        );
      } else if (result.failed > 0) {
        toast.error(
          `${result.failed} foto belum terkirim`,
          "Sinyal masih kurang stabil, silakan coba sinkronkan lagi."
        );
      }
    } finally {
      setSyncingOffline(false);
    }
  }

  async function handleDeleteOfflineItem(id: string) {
    await removeOfflinePhoto(id);
    await refreshOfflineQueue();
    toast.success("Foto offline dihapus", "Foto dihapus dari antrean lokal HP.");
  }

  async function handleNativeCameraFallback(files: File[]) {
    if (files.length === 0) return;
    setUploading(true);
    try {
      const liveGps = await getLiveBrowserGps();
      const processed = await processPhotoBeforeUpload(
        files[0],
        "LIVE_CAMERA",
        liveGps
      );
      await saveToBank(processed);
    } finally {
      setUploading(false);
    }
  }

  async function executeDelete() {
    if (!confirmDeletePhoto) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/field-photos/${confirmDeletePhoto.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        setPhotos((prev) => prev.filter((p) => p.id !== confirmDeletePhoto.id));
        setSelectedIds((prev) =>
          prev.filter((id) => id !== confirmDeletePhoto.id)
        );
        toast.success("Foto dihapus", "Foto telah dihapus dari Bank Foto.");
      }
    } finally {
      setDeleting(false);
      setConfirmDeletePhoto(null);
    }
  }

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  }

  function createLhpFromIds(ids: string[]) {
    if (ids.length === 0) return;
    const first = photos.find((p) => p.id === ids[0]);
    const dateParam = first ? getWibDateString(first.capturedAt) : "";
    const params = new URLSearchParams();
    if (dateParam) params.set("date", dateParam);
    params.set("bankPhotoIds", ids.join(","));
    router.push(`/lhp/new?${params.toString()}`);
  }

  const unusedCount = photos.filter((p) => !p.usedInLhpId).length;
  const filtered = photos.filter((p) => {
    if (filter === "UNUSED") return !p.usedInLhpId;
    if (filter === "USED") return Boolean(p.usedInLhpId);
    return true;
  });

  return (
    <div className="space-y-6">
      <LiveCameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptured={(payload) => saveToBank(payload)}
        onFallbackNativeCamera={() => nativeCameraRef.current?.click()}
      />

      <input
        ref={nativeCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          handleNativeCameraFallback(picked);
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeletePhoto)}
        title="Hapus Foto dari Bank Foto?"
        description="Foto ini akan dihapus dari daftar Bank Foto Lapangan Anda. (Jika foto sudah terlampir di LHP, foto di dalam LHP tersebut tetap aman.)"
        confirmLabel="Ya, Hapus"
        variant="danger"
        loading={deleting}
        onConfirm={executeDelete}
        onCancel={() => setConfirmDeletePhoto(null)}
      />

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Bank Foto Lapangan
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Jepret foto dokumentasi kegiatan saat di lokasi dalam 5 detik tanpa
            isi form dulu. Tetap bisa menjepret meski sedang tidak ada sinyal!
          </p>
        </div>

        <button
          type="button"
          disabled={uploading}
          onClick={() => setCameraOpen(true)}
          className="inline-flex items-center justify-center gap-2 px-5 py-3 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer shrink-0"
        >
          {uploading ? (
            <Loader2 className="w-5 h-5 animate-spin" />
          ) : (
            <Camera className="w-5 h-5" />
          )}
          {uploading
            ? "Menyimpan..."
            : isOffline
              ? "Jepret Offline"
              : "Jepret Bukti Lapangan"}
        </button>
      </div>

      {/* Offline Status Pill */}
      {isOffline && (
        <div className="rounded-xl bg-amber-50 border border-amber-300 px-4 py-3 text-xs sm:text-sm text-amber-900 flex items-center gap-2.5">
          <WifiOff className="w-4 h-4 shrink-0 text-amber-700" />
          <span>
            <strong>Mode Offline aktif:</strong> Anda tetap dapat menjepret foto
            dengan GPS satelit. Foto tersimpan sementara di HP dan dapat
            disinkronkan begitu sinyal kembali.
          </span>
        </div>
      )}

      {/* Antrean Foto Offline (IndexedDB) */}
      {offlineQueue.length > 0 && (
        <div className="rounded-2xl bg-amber-50/90 border-2 border-amber-300 p-4 sm:p-5 space-y-3 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="flex items-center gap-2 text-sm font-bold text-amber-950">
                <CloudUpload className="w-4 h-4 text-amber-700" />
                Antrean Foto Offline ({offlineQueue.length} foto di HP)
              </div>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Foto ini dijepret saat sinyal terputus. Klik sinkronkan setelah
                internet kembali agar masuk ke Bank Foto &amp; lokasi desa
                terdeteksi otomatis.
              </p>
            </div>
            <button
              type="button"
              disabled={syncingOffline || isOffline}
              onClick={handleSyncOfflineQueue}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer shrink-0"
            >
              {syncingOffline ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <CloudUpload className="w-4 h-4" />
              )}
              {syncingOffline
                ? "Menyinkronkan..."
                : `Sinkronkan ${offlineQueue.length} Foto Sekarang`}
            </button>
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {offlineQueue.map((item) => (
              <div
                key={item.id}
                className="flex items-center gap-3 rounded-xl bg-white border border-amber-200 p-2.5"
              >
                <OfflinePhotoThumb blob={item.blob} />
                <div className="min-w-0 flex-1 space-y-0.5 text-xs">
                  <div className="font-bold text-slate-900 truncate">
                    {formatIndonesianDateTime(item.capturedAt)}
                  </div>
                  {item.latitude !== null && item.longitude !== null ? (
                    <div className="text-[11px] text-emerald-700 font-medium flex items-center gap-1">
                      <MapPin className="w-3 h-3 shrink-0" />
                      GPS tersimpan
                      {item.accuracyMeters
                        ? ` (±${Math.round(item.accuracyMeters)}m)`
                        : ""}
                    </div>
                  ) : (
                    <div className="text-[11px] text-slate-500">
                      Tanpa GPS (hanya waktu tersimpan)
                    </div>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => handleDeleteOfflineItem(item.id)}
                  className="p-1.5 rounded-lg text-slate-400 hover:bg-red-50 hover:text-red-600 cursor-pointer shrink-0"
                  title="Hapus dari antrean offline"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Filter Pills + Selected Action */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: "ALL", label: `Semua (${photos.length})` },
              { id: "UNUSED", label: `Belum Dipakai (${unusedCount})` },
              {
                id: "USED",
                label: `Sudah di LHP (${photos.length - unusedCount})`,
              },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              onClick={() => setFilter(tab.id)}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                filter === tab.id
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {selectedIds.length > 0 && (
          <button
            type="button"
            onClick={() => createLhpFromIds(selectedIds)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold shadow-sm cursor-pointer"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP dengan {selectedIds.length} Foto Terpilih
          </button>
        )}
      </div>

      {/* Photo Grid */}
      {loading ? (
        <div className="py-16 flex justify-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat Bank Foto...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <Images className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800">
            Bank Foto Lapangan masih kosong
          </h3>
          <p className="text-sm text-slate-500 mt-1 mb-5 max-w-md mx-auto">
            Saat berada di lokasi kegiatan, cukup tap tombol di bawah untuk
            menyimpan foto dokumentasi langsung ke akun Anda.
          </p>
          <button
            type="button"
            onClick={() => setCameraOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold cursor-pointer"
          >
            <Camera className="w-4 h-4" />
            Jepret Foto Pertama
          </button>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((item) => {
            const isSelected = selectedIds.includes(item.id);
            const stamp = formatPhotoStamp(item.locationLabel, item.capturedAt);
            const hasCoords = item.latitude !== null && item.longitude !== null;
            const accurateEnough = isGpsAccurateForLabel(item.accuracyMeters);

            return (
              <div
                key={item.id}
                className={`bg-white rounded-2xl border overflow-hidden shadow-xs flex flex-col transition ${
                  isSelected
                    ? "border-sky-600 ring-2 ring-sky-200"
                    : "border-slate-200"
                }`}
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={item.imageUrl}
                    alt={item.note || "Foto Lapangan"}
                    className="w-full h-full object-cover"
                  />
                  {/* Multi-select checkbox */}
                  <button
                    type="button"
                    onClick={() => toggleSelect(item.id)}
                    className={`absolute top-2.5 left-2.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition cursor-pointer ${
                      isSelected
                        ? "bg-sky-600 border-sky-600 text-white"
                        : "bg-white/90 border-slate-300 text-transparent hover:border-sky-500"
                    }`}
                    title="Pilih foto untuk LHP"
                  >
                    <Check className="w-4 h-4" />
                  </button>

                  {/* Delete */}
                  <button
                    type="button"
                    onClick={() => setConfirmDeletePhoto(item)}
                    className="absolute top-2.5 right-2.5 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                    title="Hapus foto"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between text-xs">
                  <div className="space-y-1.5">
                    {stamp && (
                      <div className="rounded-lg bg-slate-50 border border-slate-200 px-2.5 py-1.5 text-[11px] font-medium text-slate-800 leading-snug">
                        {stamp}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-1.5">
                      {hasCoords && accurateEnough ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-800 border border-emerald-200">
                          <MapPin className="w-3 h-3" />
                          GPS
                          {item.accuracyMeters
                            ? ` ±${Math.round(item.accuracyMeters)}m`
                            : " Aktif"}
                        </span>
                      ) : hasCoords && !accurateEnough ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          <AlertTriangle className="w-3 h-3" />
                          GPS kasar (&gt;{MAX_ACCURATE_GPS_METERS}m)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600 border border-slate-200">
                          Tanpa GPS
                        </span>
                      )}

                      {item.usedInLhpId ? (
                        <Link
                          href={`/lhp/${item.usedInLhpId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100 truncate max-w-full"
                        >
                          Dipakai: {item.usedLhpDestination}
                        </Link>
                      ) : (
                        <span className="inline-block px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Belum dipakai
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2 border-t border-slate-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => createLhpFromIds([item.id])}
                      className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      <FilePlus2 className="w-3.5 h-3.5" />
                      Buat LHP dari Foto Ini
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function BankFotoPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 flex justify-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <BankFotoContent />
    </Suspense>
  );
}
