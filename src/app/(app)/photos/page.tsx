"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  Camera,
  Check,
  CheckCircle2,
  ExternalLink,
  FilePlus2,
  Images,
  Loader2,
  MapPin,
  Trash2,
} from "lucide-react";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
} from "@/lib/photo-client";
import { formatIndonesianDateTime } from "@/lib/utils";

interface FieldPhotoItem {
  id: string;
  imageUrl: string;
  note: string | null;
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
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

function BankFotoContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);

  const [photos, setPhotos] = useState<FieldPhotoItem[]>([]);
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

  async function loadPhotos() {
    setLoading(true);
    try {
      const res = await fetch("/api/field-photos");
      if (res.ok) {
        const data = await res.json();
        setPhotos(data.photos || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadPhotos();
  }, []);

  useEffect(() => {
    if (searchParams.get("capture") === "1") {
      setCameraOpen(true);
    }
  }, [searchParams]);

  async function saveToBank(payload: ExtractedPhotoPayload) {
    setUploading(true);
    setError("");
    setNotice("");
    try {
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
        setError(data.error || "Gagal menyimpan foto ke Bank Foto");
        return;
      }

      setNotice(
        payload.latitude !== null
          ? `Foto tersimpan ke Bank Foto dengan GPS terkunci (${payload.latitude.toFixed(5)}, ${payload.longitude?.toFixed(5)})!`
          : "Foto tersimpan ke Bank Foto (GPS belum terkunci)."
      );
      await loadPhotos();
    } finally {
      setUploading(false);
    }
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
            Jepret bukti foto &amp; GPS saat di lokasi dalam 5 detik tanpa isi
            form dulu. Lengkapi LHP-nya nanti pas santai di HP atau laptop!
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
          {uploading ? "Menyimpan..." : "Jepret Bukti Lapangan"}
        </button>
      </div>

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
            menyimpan foto beserta koordinat GPS real-time ke akun Anda.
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

                  {/* Status Badge */}
                  <div className="absolute bottom-2 left-2">
                    {item.latitude !== null && item.longitude !== null ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-600 text-white shadow">
                        <MapPin className="w-3 h-3" /> GPS Terkunci
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-800/80 text-white">
                        Tanpa GPS
                      </span>
                    )}
                  </div>
                </div>

                <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between text-xs">
                  <div className="space-y-1">
                    <div className="font-bold text-slate-900">
                      {formatIndonesianDateTime(item.capturedAt)}
                    </div>
                    {item.latitude !== null && item.longitude !== null && (
                      <a
                        href={`https://www.google.com/maps?q=${item.latitude},${item.longitude}`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-sky-700 hover:underline font-mono text-[11px]"
                      >
                        {item.latitude.toFixed(5)}, {item.longitude.toFixed(5)}
                        {item.accuracyMeters
                          ? ` (±${Math.round(item.accuracyMeters)}m)`
                          : ""}
                        <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    {item.usedInLhpId ? (
                      <div className="pt-1">
                        <Link
                          href={`/lhp/${item.usedInLhpId}`}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200 hover:bg-sky-100"
                        >
                          Sudah dipakai di LHP: {item.usedLhpDestination}
                        </Link>
                      </div>
                    ) : (
                      <div className="pt-1">
                        <span className="inline-block px-2 py-0.5 rounded-full text-[11px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                          Belum dipakai di LHP
                        </span>
                      </div>
                    )}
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
