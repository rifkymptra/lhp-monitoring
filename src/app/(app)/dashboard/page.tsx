"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  ArrowRight,
  CalendarDays,
  Camera,
  CheckCircle2,
  Clock,
  CloudUpload,
  FilePlus2,
  FileStack,
  FileText,
  Images,
  Loader2,
  MapPin,
  Settings,
  Sparkles,
  UserCircle2,
} from "lucide-react";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import { useCurrentUser } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
} from "@/lib/photo-client";
import {
  countOfflinePhotos,
  enqueueOfflinePhoto,
  syncOfflinePhotos,
} from "@/lib/offline-photo-queue";

interface MeSummary {
  name?: string;
  role?: "ADMIN" | "PIMPINAN" | "PEGAWAI";
  canMonitor?: boolean;
  signatureUrl?: string | null;
}

function getGreetingByTime(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default function DashboardPage() {
  const toast = useToast();
  const currentUser = useCurrentUser();
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);

  const me: MeSummary = currentUser || {};
  const [summary, setSummary] = useState({ total: 0, final: 0, draft: 0 });
  const [unusedBankPhotos, setUnusedBankPhotos] = useState(0);
  const [loading, setLoading] = useState(true);

  // Quick 5-second field capture directly from Beranda
  const [cameraOpen, setCameraOpen] = useState(false);
  const [savingQuickPhoto, setSavingQuickPhoto] = useState(false);
  const [offlineCount, setOfflineCount] = useState(0);
  const [syncingOffline, setSyncingOffline] = useState(false);

  useEffect(() => {
    countOfflinePhotos().then(setOfflineCount);
    const onOnline = () => {
      countOfflinePhotos().then(setOfflineCount);
    };
    window.addEventListener("online", onOnline);
    return () => window.removeEventListener("online", onOnline);
  }, []);

  useEffect(() => {
    Promise.all([
      fetch("/api/lhps?summaryOnly=1").then((r) =>
        r.ok ? r.json() : { summary: { total: 0, final: 0, draft: 0 } }
      ),
      fetch("/api/field-photos?summaryOnly=1").then((r) =>
        r.ok ? r.json() : { unusedCount: 0 }
      ),
    ])
      .then(([lhpData, bankData]) => {
        if (lhpData.summary) setSummary(lhpData.summary);
        if (typeof bankData.unusedCount === "number") {
          setUnusedBankPhotos(bankData.unusedCount);
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, []);

  async function handleQuickCaptureSave(payload: ExtractedPhotoPayload) {
    setSavingQuickPhoto(true);
    try {
      if (typeof navigator !== "undefined" && !navigator.onLine) {
        await enqueueOfflinePhoto(payload);
        setOfflineCount((n) => n + 1);
        toast.info(
          "Disimpan ke Antrean Offline",
          "Foto & GPS aman di HP. Sinkronkan 1 klik saat sinyal kembali."
        );
        return;
      }

      const fd = new FormData();
      fd.append("file", payload.file);
      if (payload.latitude !== null)
        fd.append("latitude", String(payload.latitude));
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
        const data = await res.json().catch(() => ({}));
        const detectedLoc = data.photo?.locationLabel as
          | string
          | null
          | undefined;
        setUnusedBankPhotos((n) => n + 1);
        toast.success(
          "Foto tersimpan ke Bank Foto!",
          detectedLoc
            ? `Lokasi: ${detectedLoc}`
            : "Anda dapat melengkapi LHP-nya kapan saja."
        );
      } else {
        toast.error("Gagal menyimpan foto ke Bank Foto.");
      }
    } catch {
      await enqueueOfflinePhoto(payload);
      setOfflineCount((n) => n + 1);
      toast.info(
        "Disimpan ke Antrean Offline",
        "Koneksi terputus — foto & GPS diamankan di HP hingga sinyal kembali."
      );
    } finally {
      setSavingQuickPhoto(false);
    }
  }

  async function handleSyncOfflineFromHome() {
    if (syncingOffline || offlineCount === 0) return;
    setSyncingOffline(true);
    try {
      const res = await syncOfflinePhotos();
      const remaining = await countOfflinePhotos();
      setOfflineCount(remaining);
      if (res.synced > 0) {
        setUnusedBankPhotos((n) => n + res.synced);
        toast.success(
          `${res.synced} foto offline tersinkronkan!`,
          "Tersimpan di Bank Foto lengkap dengan lokasi & waktu."
        );
      } else if (res.failed > 0) {
        toast.error(
          "Belum dapat menyinkronkan",
          "Pastikan koneksi internet sudah stabil lalu coba lagi."
        );
      }
    } finally {
      setSyncingOffline(false);
    }
  }

  const menuCards = [
    {
      href: "/lhp/new",
      title: "Buat LHP Baru",
      desc: "Isi laporan perjalanan dinas, form SPKRT, atau kegiatan lain.",
      icon: FilePlus2,
      accentBg: "bg-sky-700 text-white",
      cardStyle:
        "border-sky-200 bg-gradient-to-br from-sky-50/70 via-white to-white hover:border-sky-400",
      badge: null as string | null,
    },
    {
      href: "/rekap",
      title: "Rekap & Ekspor LHP",
      desc: "Lihat daftar LHP per kegiatan, edit, & gabung banyak LHP ke 1 PDF/Word.",
      icon: FileStack,
      accentBg: "bg-emerald-600 text-white",
      cardStyle: "border-slate-200 bg-white hover:border-emerald-300",
      badge: summary.total > 0 ? `${summary.total} LHP` : null,
    },
    {
      href: "/photos",
      title: "Bank Foto Lapangan",
      desc: "Kelola foto hasil jepretan lapangan & buat LHP langsung dari foto.",
      icon: Images,
      accentBg: "bg-indigo-600 text-white",
      cardStyle: "border-slate-200 bg-white hover:border-indigo-300",
      badge: unusedBankPhotos > 0 ? `${unusedBankPhotos} belum dipakai` : null,
    },
    {
      href: "/calendar",
      title: "Kalender Dinas",
      desc: me.canMonitor
        ? "Lihat jadwal LHP pribadi, agenda kantor, serta Kalender Tim."
        : "Cek jadwal LHP per tanggal & agenda pengingat dari kantor.",
      icon: CalendarDays,
      accentBg: "bg-amber-500 text-white",
      cardStyle: "border-slate-200 bg-white hover:border-amber-300",
      badge: null,
    },
    ...(me.canMonitor
      ? [
          {
            href: "/monitoring",
            title: "Monitoring Peta",
            desc: "Pantau sebaran titik lokasi dokumentasi lapangan anggota tim.",
            icon: MapPin,
            accentBg: "bg-teal-600 text-white",
            cardStyle: "border-slate-200 bg-white hover:border-teal-300",
            badge: "Ketua / Pimpinan",
          },
        ]
      : []),
    {
      href: "/profile",
      title: "Profil & Tanda Tangan",
      desc: "Atur nama, NIP, ganti password, serta tanda tangan digital LHP.",
      icon: UserCircle2,
      accentBg: "bg-slate-700 text-white",
      cardStyle: "border-slate-200 bg-white hover:border-slate-400",
      badge:
        !loading && me.name && !me.signatureUrl ? "Belum ada TTD" : null,
    },
    ...(me.role === "ADMIN"
      ? [
          {
            href: "/admin",
            title: "Panel Admin",
            desc: "Kelola pegawai, import Excel, tim kegiatan, penanda & Kepala BPS.",
            icon: Settings,
            accentBg: "bg-slate-900 text-white",
            cardStyle: "border-slate-200 bg-white hover:border-slate-400",
            badge: "Admin",
          },
          {
            href: "/admin/forms",
            title: "Template Form Builder",
            desc: "Desain & kelola layout kuesioner kustom untuk berbagai kegiatan.",
            icon: Sparkles,
            accentBg: "bg-violet-600 text-white",
            cardStyle: "border-slate-200 bg-white hover:border-violet-300",
            badge: "Admin",
          },
        ]
      : []),
  ];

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

      {/* Minimalist Greeting Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs font-semibold text-sky-700">
            {getGreetingByTime()}
            {me.name ? `, ${me.name}` : ""}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight mt-0.5">
            Beranda SIPANDU
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pilih menu di bawah untuk mulai mencatat atau mengelola perjalanan
            dinas Anda.
          </p>
        </div>
      </div>

      {/* Ringkasan Singkat (Klik langsung menuju /rekap terfilter) */}
      <div className="grid grid-cols-3 gap-3">
        <Link
          href="/rekap"
          className="bg-white rounded-2xl border border-slate-200 hover:border-sky-300 p-4 shadow-xs transition group"
        >
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <FileText className="w-3.5 h-3.5 text-slate-400" />
            Total LHP
          </div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {loading ? "–" : summary.total}
          </div>
        </Link>

        <Link
          href="/rekap?status=FINAL"
          className="bg-white rounded-2xl border border-slate-200 hover:border-sky-300 p-4 shadow-xs transition group"
        >
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <CheckCircle2 className="w-3.5 h-3.5 text-sky-600" />
            Final
          </div>
          <div className="text-2xl font-bold text-sky-700 mt-1">
            {loading ? "–" : summary.final}
          </div>
        </Link>

        <Link
          href="/rekap?status=DRAFT"
          className="bg-white rounded-2xl border border-slate-200 hover:border-amber-300 p-4 shadow-xs transition group"
        >
          <div className="text-xs font-medium text-slate-500 flex items-center gap-1.5">
            <Clock className="w-3.5 h-3.5 text-amber-500" />
            Draft
          </div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {loading ? "–" : summary.draft}
          </div>
        </Link>
      </div>

      {/* Banner Antrean Foto Offline (jika ada foto dijepret saat blank spot) */}
      {offlineCount > 0 && (
        <div className="rounded-2xl bg-amber-50 border-2 border-amber-300 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
          <div className="flex items-start gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
              <CloudUpload className="w-5 h-5" />
            </div>
            <div>
              <div className="text-sm font-bold text-amber-950">
                {offlineCount} Foto Offline Menunggu Sinkronisasi
              </div>
              <p className="text-xs text-amber-900/80 mt-0.5">
                Foto lapangan yang dijepret tanpa sinyal sudah aman di HP Anda.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncingOffline}
              onClick={handleSyncOfflineFromHome}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-xs font-bold cursor-pointer"
            >
              {syncingOffline ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <CloudUpload className="w-3.5 h-3.5" />
              )}
              {syncingOffline ? "Menyinkronkan..." : "Sinkronkan Sekarang"}
            </button>
            <Link
              href="/photos"
              className="px-3 py-2 rounded-xl border border-amber-300 bg-white text-amber-900 text-xs font-semibold hover:bg-amber-100"
            >
              Lihat
            </Link>
          </div>
        </div>
      )}

      {/* Quick Field Capture Banner (5 detik saat di desa/lapangan) */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-800 via-sky-700 to-indigo-700 text-white p-5 shadow-md flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full">
            <Camera className="w-3.5 h-3.5" />
            Aksi Cepat Lapangan
          </div>
          <h2 className="text-base sm:text-lg font-bold">
            Sedang di Lokasi Tugas? Jepret Foto Dulu dalam 5 Detik!
          </h2>
          <p className="text-xs sm:text-sm text-sky-100/90 max-w-xl">
            Foto langsung tersimpan aman di Bank Foto Lapangan. Pengisian LHP
            dapat dilengkapi santai di kantor atau di rumah.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={savingQuickPhoto}
            onClick={() => setCameraOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-white text-sky-900 hover:bg-sky-50 font-bold text-xs sm:text-sm shadow-sm cursor-pointer transition"
          >
            {savingQuickPhoto ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Camera className="w-4 h-4" />
            )}
            {savingQuickPhoto ? "Menyimpan..." : "Jepret Foto Cepat"}
          </button>
        </div>
      </div>

      {/* Navigation Grid Hub */}
      <div className="space-y-3">
        <h2 className="text-xs font-bold uppercase tracking-wider text-slate-400 px-0.5">
          Menu Utama
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
          {menuCards.map((card) => {
            const Icon = card.icon;
            return (
              <Link
                key={card.href}
                href={card.href}
                className={`group rounded-2xl border p-5 shadow-xs transition flex flex-col justify-between gap-4 ${card.cardStyle}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shadow-xs shrink-0 ${card.accentBg}`}
                  >
                    <Icon className="w-5 h-5" />
                  </div>
                  {card.badge && (
                    <span
                      className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                        card.badge === "Belum ada TTD"
                          ? "bg-amber-100 text-amber-800"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {card.badge}
                    </span>
                  )}
                </div>

                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-bold text-slate-900 group-hover:text-sky-700 transition">
                      {card.title}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-sky-600 group-hover:translate-x-0.5 transition shrink-0" />
                  </div>
                  <p className="text-xs text-slate-500 mt-1 leading-relaxed">
                    {card.desc}
                  </p>
                </div>
              </Link>
            );
          })}
        </div>
      </div>
    </div>
  );
}
