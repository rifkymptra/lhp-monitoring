"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Images,
  Loader2,
  MapPin,
  Pencil,
  Trash2,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
} from "@/lib/photo-client";

interface LhpPhotoItem {
  id: string;
  imageUrl: string;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
}

interface LhpItem {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  teamFormType?: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  photos: LhpPhotoItem[];
}

export default function DashboardPage() {
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);
  const [lhps, setLhps] = useState<LhpItem[]>([]);
  const [unusedBankPhotos, setUnusedBankPhotos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "DRAFT" | "FINAL">(
    "ALL"
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<LhpItem | null>(
    null
  );

  // Quick 5-second field capture directly from Dashboard
  const [cameraOpen, setCameraOpen] = useState(false);
  const [savingQuickPhoto, setSavingQuickPhoto] = useState(false);
  const [quickNotice, setQuickNotice] = useState("");

  async function loadData() {
    setLoading(true);
    try {
      const [lhpRes, bankRes] = await Promise.all([
        fetch("/api/lhps"),
        fetch("/api/field-photos"),
      ]);
      if (lhpRes.ok) {
        const data = await lhpRes.json();
        setLhps(data.lhps || []);
      }
      if (bankRes.ok) {
        const bData = await bankRes.json();
        const unused = (bData.photos || []).filter(
          (p: { usedInLhpId: string | null }) => !p.usedInLhpId
        ).length;
        setUnusedBankPhotos(unused);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadData();
  }, []);

  async function handleQuickCaptureSave(payload: ExtractedPhotoPayload) {
    setSavingQuickPhoto(true);
    setQuickNotice("");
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
      if (res.ok) {
        setUnusedBankPhotos((n) => n + 1);
        setQuickNotice(
          payload.latitude !== null
            ? `Bukti foto + GPS (${payload.latitude.toFixed(5)}, ${payload.longitude?.toFixed(5)}) tersimpan ke Bank Foto! Anda bisa melengkapi LHP-nya nanti kapan saja.`
            : "Foto tersimpan ke Bank Foto Lapangan!"
        );
      }
    } finally {
      setSavingQuickPhoto(false);
    }
  }

  async function executeDelete() {
    if (!confirmDeleteItem) return;
    const id = confirmDeleteItem.id;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/lhps/${id}`, { method: "DELETE" });
      if (res.ok) {
        setLhps((prev) => prev.filter((item) => item.id !== id));
      }
    } finally {
      setDeletingId(null);
      setConfirmDeleteItem(null);
    }
  }

  const filtered =
    filterStatus === "ALL"
      ? lhps
      : lhps.filter((item) => item.status === filterStatus);

  const totalFinal = lhps.filter((l) => l.status === "FINAL").length;
  const totalDraft = lhps.filter((l) => l.status === "DRAFT").length;
  const totalVerified = lhps.filter((l) =>
    l.photos.some((p) => p.gpsStatus === "VERIFIED")
  ).length;

  function renderGpsBadge(photos: LhpPhotoItem[]) {
    if (photos.some((p) => p.gpsStatus === "VERIFIED")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <MapPin className="w-3 h-3" /> GPS Terverifikasi
        </span>
      );
    }
    if (photos.some((p) => p.gpsStatus === "DATE_MISMATCH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="w-3 h-3" /> Tanggal Foto Beda
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
        Tanpa GPS
      </span>
    );
  }

  return (
    <div className="space-y-6">
      <LiveCameraModal
        open={cameraOpen}
        onClose={() => setCameraOpen(false)}
        onCaptured={(payload) => handleQuickCaptureSave(payload)}
        onFallbackNativeCamera={() => nativeCameraRef.current?.click()}
      />

      <input
        ref={nativeCameraRef}
        type="file"
        accept="image/*"
        capture="environment"
        className="hidden"
        onChange={async (e) => {
          const picked = Array.from(e.target.files || []);
          e.target.value = "";
          if (picked.length > 0) {
            const liveGps = await getLiveBrowserGps();
            const processed = await processPhotoBeforeUpload(
              picked[0],
              "LIVE_CAMERA",
              liveGps
            );
            await handleQuickCaptureSave(processed);
          }
        }}
      />

      <ConfirmDialog
        open={Boolean(confirmDeleteItem)}
        title="Hapus Laporan Hasil Perjalanan?"
        description={
          confirmDeleteItem
            ? `LHP "${confirmDeleteItem.destination}" (${formatIndonesianDate(confirmDeleteItem.taskDate)}) beserta seluruh foto dokumentasinya akan dihapus permanen. Tanggal tersebut akan kembali kosong.`
            : ""
        }
        confirmLabel="Ya, Hapus LHP"
        variant="danger"
        loading={Boolean(deletingId)}
        onConfirm={executeDelete}
        onCancel={() => setConfirmDeleteItem(null)}
      />

      {/* Quick Field Capture Banner (5 Detik di Lapangan!) */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-800 via-sky-700 to-blue-700 p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full text-sky-100">
            <MapPin className="w-3 h-3" /> Mode Lapangan Cepat
          </div>
          <h2 className="text-lg font-bold leading-snug">
            Sedang di Lokasi? Jepret Foto Dulu, Bikin LHP Pas Santai!
          </h2>
          <p className="text-xs text-sky-100/90 max-w-xl">
            Foto + koordinat GPS real-time langsung tersimpan aman di{" "}
            <strong>Bank Foto Lapangan</strong> akun Anda. Nanti tinggal pilih
            fotonya saat membuat LHP di HP maupun laptop.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            disabled={savingQuickPhoto}
            onClick={() => setCameraOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white hover:bg-sky-50 text-sky-900 text-sm font-bold shadow cursor-pointer transition"
          >
            {savingQuickPhoto ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4 text-sky-700" />
            )}
            {savingQuickPhoto ? "Menyimpan..." : "Jepret Bukti Sekarang"}
          </button>
          <Link
            href="/photos"
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-xl bg-sky-900/50 hover:bg-sky-900/70 border border-white/20 text-white text-xs font-semibold transition"
          >
            <Images className="w-4 h-4" />
            Bank Foto
            {unusedBankPhotos > 0 && (
              <span className="ml-0.5 px-1.5 py-0.2 rounded-full bg-amber-400 text-slate-900 text-[11px] font-extrabold">
                {unusedBankPhotos}
              </span>
            )}
          </Link>
        </div>
      </div>

      {quickNotice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{quickNotice}</span>
          </div>
          <Link
            href="/photos"
            className="text-xs font-bold underline shrink-0 text-emerald-900"
          >
            Lihat Bank Foto →
          </Link>
        </div>
      )}

      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Laporan Hasil Perjalanan Saya
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Riwayat LHP tersimpan di akun Anda — siap unduh DOCX &amp; PDF.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/calendar"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition"
          >
            <CalendarDays className="w-4 h-4 text-sky-600" />
            Kalender
          </Link>
          <Link
            href="/lhp/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold shadow-sm transition"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP Baru
          </Link>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total LHP</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {lhps.length}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Final</div>
          <div className="text-2xl font-bold text-sky-700 mt-1">
            {totalFinal}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Draft</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {totalDraft}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            GPS Terverifikasi
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            {totalVerified}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        {(["ALL", "FINAL", "DRAFT"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilterStatus(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              filterStatus === tab
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab === "ALL" ? "Semua" : tab === "FINAL" ? "Final" : "Draft"}
          </button>
        ))}
      </div>

      {/* LHP List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat daftar LHP...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800">Belum ada LHP</h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Klik tombol di bawah untuk membuat laporan perjalanan dinas pertama
            Anda.
          </p>
          <Link
            href="/lhp/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP Pertama
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-sky-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: item.teamColor || "#0284c7" }}
                  >
                    {item.teamCode}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {formatIndonesianDate(item.taskDate)}
                  </span>
                  {item.status === "FINAL" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200">
                      <CheckCircle2 className="w-3 h-3" /> Final
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                      <Clock className="w-3 h-3" /> Draft
                    </span>
                  )}
                  {renderGpsBadge(item.photos)}
                </div>

                <Link
                  href={`/lhp/${item.id}`}
                  className="block text-base font-bold text-slate-900 hover:text-sky-700 truncate"
                >
                  {item.destination}
                </Link>
                <p className="text-xs text-slate-500 line-clamp-1">
                  {item.perihal} · {item.photos.length} foto dokumentasi
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={`/api/lhps/${item.id}/docx?mode=lhp`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 transition"
                  title="Unduh LHP Saja (.docx)"
                >
                  <Download className="w-3.5 h-3.5 text-sky-700" />
                  LHP DOCX
                </a>
                <a
                  href={`/api/lhps/${item.id}/pdf?mode=lhp`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-slate-700 transition"
                  title="Unduh LHP Saja (.pdf)"
                >
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  LHP PDF
                </a>
                {item.teamFormType === "SPKRT_2027" && (
                  <a
                    href={`/api/lhps/${item.id}/docx?mode=full`}
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-800 transition"
                    title="Unduh Form Pengawasan + LHP (3 Halaman .docx)"
                  >
                    <Download className="w-3.5 h-3.5 text-sky-700" />
                    Form+LHP
                  </a>
                )}
                <Link
                  href={`/lhp/${item.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </Link>
                <button
                  onClick={() => setConfirmDeleteItem(item)}
                  disabled={deletingId === item.id}
                  className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition cursor-pointer"
                  title="Hapus LHP"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
