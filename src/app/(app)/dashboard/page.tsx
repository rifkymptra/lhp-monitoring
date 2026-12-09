"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Images,
  Loader2,
  Pencil,
  Search,
  Trash2,
  X,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DownloadButton } from "@/components/DownloadButton";
import { LiveCameraModal } from "@/components/LiveCameraModal";
import { useToast } from "@/components/ToastProvider";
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

interface TeamFilterOption {
  id: string;
  code: string;
  name: string;
}

const PAGE_SIZE = 10;

function getGreetingByTime(): string {
  const hour = new Date().getHours();
  if (hour >= 4 && hour < 11) return "Selamat pagi";
  if (hour >= 11 && hour < 15) return "Selamat siang";
  if (hour >= 15 && hour < 18) return "Selamat sore";
  return "Selamat malam";
}

export default function DashboardPage() {
  const toast = useToast();
  const nativeCameraRef = useRef<HTMLInputElement | null>(null);
  const [userName, setUserName] = useState("");
  const [lhps, setLhps] = useState<LhpItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    final: 0,
    draft: 0,
    verified: 0,
  });
  const [teamOptions, setTeamOptions] = useState<TeamFilterOption[]>([]);
  const [pagination, setPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  });

  // Filters & Search
  const [page, setPage] = useState(1);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "DRAFT" | "FINAL">(
    "ALL"
  );
  const [filterTeamId, setFilterTeamId] = useState("");
  const [filterMonth, setFilterMonth] = useState("");
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");

  const [unusedBankPhotos, setUnusedBankPhotos] = useState(0);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<LhpItem | null>(
    null
  );

  // Quick 5-second field capture directly from Dashboard
  const [cameraOpen, setCameraOpen] = useState(false);
  const [savingQuickPhoto, setSavingQuickPhoto] = useState(false);
  const [quickNotice, setQuickNotice] = useState("");

  // Debounce search input
  useEffect(() => {
    const t = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Load user name & unused Bank Foto count sekali saat mount
  useEffect(() => {
    Promise.all([
      fetch("/api/auth/me").then(
        (r) => (r.ok ? r.json() : {}) as Promise<{ user?: { name?: string } }>
      ),
      fetch("/api/field-photos").then((r) => (r.ok ? r.json() : { photos: [] })),
    ])
      .then(([meData, bData]) => {
        if (meData.user?.name) setUserName(meData.user.name);
        const unused = (bData.photos || []).filter(
          (p: { usedInLhpId: string | null }) => !p.usedInLhpId
        ).length;
        setUnusedBankPhotos(unused);
      })
      .catch(() => {});
  }, []);

  // Load Paginated LHP list whenever filters/page change
  async function fetchLhps(targetPage = page) {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
        status: filterStatus,
      });
      if (filterTeamId) params.set("teamId", filterTeamId);
      if (filterMonth) params.set("month", filterMonth);
      if (debouncedSearch) params.set("search", debouncedSearch);

      const res = await fetch(`/api/lhps?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setLhps(data.lhps || []);
        if (data.summary) setSummary(data.summary);
        if (data.teams) setTeamOptions(data.teams);
        if (data.pagination) setPagination(data.pagination);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchLhps(page);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [page, filterStatus, filterTeamId, filterMonth, debouncedSearch]);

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
          "Foto dokumentasi tersimpan ke Bank Foto Lapangan! Anda bisa melengkapi LHP-nya kapan saja."
        );
        toast.success(
          "Foto tersimpan ke Bank Foto!",
          "Anda dapat melengkapi LHP-nya kapan saja."
        );
      } else {
        toast.error("Gagal menyimpan foto ke Bank Foto.");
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
        toast.success("LHP dihapus", "Laporan perjalanan dinas telah dihapus.");
        await fetchLhps(page);
      } else {
        toast.error("Gagal menghapus LHP.");
      }
    } finally {
      setDeletingId(null);
      setConfirmDeleteItem(null);
    }
  }

  function resetFilters() {
    setFilterStatus("ALL");
    setFilterTeamId("");
    setFilterMonth("");
    setSearchInput("");
    setDebouncedSearch("");
    setPage(1);
  }

  const hasActiveFilter =
    filterStatus !== "ALL" ||
    Boolean(filterTeamId) ||
    Boolean(filterMonth) ||
    Boolean(debouncedSearch);

  const startIdx =
    pagination.totalItems === 0
      ? 0
      : (pagination.page - 1) * pagination.pageSize + 1;
  const endIdx = Math.min(
    pagination.page * pagination.pageSize,
    pagination.totalItems
  );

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

      {/* Minimalist Welcome Greeting */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            {getGreetingByTime()}
            {userName ? `, ${userName}` : ""}!
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola dokumentasi lapangan dan susun Laporan Hasil Perjalanan Dinas
            Anda dengan mudah.
          </p>
        </div>
      </div>

      {/* Quick Field Capture Banner (5 Detik di Lapangan!) */}
      <div className="rounded-2xl bg-gradient-to-r from-sky-800 via-sky-700 to-blue-700 p-5 text-white shadow-sm flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider bg-white/15 px-2.5 py-0.5 rounded-full text-sky-100">
            <Camera className="w-3 h-3" /> Mode Lapangan Cepat
          </div>
          <h2 className="text-lg font-bold leading-snug">
            Sedang di Lokasi? Jepret Foto Dulu, Bikin LHP Pas Santai!
          </h2>
          <p className="text-xs text-sky-100/90 max-w-xl">
            Foto dokumentasi langsung tersimpan aman di{" "}
            <strong>Bank Foto Lapangan</strong> akun Anda. Nanti tinggal pilih
            fotonya saat menyusun LHP di HP maupun laptop.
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

      {/* Section Title & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">
            Laporan Hasil Perjalanan Saya
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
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

      {/* KPI Summary (Keseluruhan) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total LHP</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Final</div>
          <div className="text-2xl font-bold text-sky-700 mt-1">
            {summary.final}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Draft</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {summary.draft}
          </div>
        </div>
        <Link
          href="/photos"
          className="bg-white rounded-2xl border border-slate-200 hover:border-sky-300 p-4 shadow-xs transition block"
        >
          <div className="text-xs font-medium text-slate-500">
            Bank Foto Belum Dipakai
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            {unusedBankPhotos}
          </div>
        </Link>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
        <div className="grid sm:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Cari tujuan, perihal, atau kegiatan..."
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
            />
          </div>

          <select
            value={filterTeamId}
            onChange={(e) => {
              setFilterTeamId(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
          >
            <option value="">Semua Kegiatan</option>
            {teamOptions.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.code}] {t.name}
              </option>
            ))}
          </select>

          <input
            type="month"
            value={filterMonth}
            onChange={(e) => {
              setFilterMonth(e.target.value);
              setPage(1);
            }}
            className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
            title="Filter per bulan"
          />
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {(["ALL", "FINAL", "DRAFT"] as const).map((tab) => (
              <button
                key={tab}
                onClick={() => {
                  setFilterStatus(tab);
                  setPage(1);
                }}
                className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                  filterStatus === tab
                    ? "bg-slate-900 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                }`}
              >
                {tab === "ALL" ? "Semua" : tab === "FINAL" ? "Final" : "Draft"}
              </button>
            ))}
          </div>

          {hasActiveFilter && (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Reset Filter
            </button>
          )}
        </div>
      </div>

      {/* LHP List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat daftar LHP...
        </div>
      ) : lhps.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800">
            {hasActiveFilter
              ? "Tidak ada LHP yang cocok dengan filter"
              : "Belum ada LHP"}
          </h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            {hasActiveFilter
              ? "Coba ubah kata kunci pencarian atau reset filter di atas."
              : "Klik tombol di bawah untuk membuat laporan perjalanan dinas pertama Anda."}
          </p>
          {hasActiveFilter ? (
            <button
              type="button"
              onClick={resetFilters}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
            >
              Reset Filter
            </button>
          ) : (
            <Link
              href="/lhp/new"
              className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
            >
              <FilePlus2 className="w-4 h-4" />
              Buat LHP Pertama
            </Link>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid gap-3.5">
            {lhps.map((item) => (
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
                  <DownloadButton
                    url={`/api/lhps/${item.id}/docx?mode=lhp`}
                    fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.docx`}
                    label="LHP DOCX"
                    loadingLabel="DOCX..."
                    iconClassName="w-3.5 h-3.5 text-sky-700"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 transition"
                    title="Unduh LHP Saja (.docx)"
                  />
                  <DownloadButton
                    url={`/api/lhps/${item.id}/pdf?mode=lhp`}
                    fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.pdf`}
                    label="LHP PDF"
                    loadingLabel="PDF..."
                    iconClassName="w-3.5 h-3.5 text-rose-600"
                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-slate-700 transition"
                    title="Unduh LHP Saja (.pdf)"
                  />
                  {(item.teamFormType === "SPKRT_2027" ||
                    item.teamFormType === "CUSTOM_BUILDER") && (
                    <DownloadButton
                      url={`/api/lhps/${item.id}/docx?mode=full`}
                      fallbackFileName={`FORM_DAN_LHP_${item.teamCode}_${item.taskDate}.docx`}
                      label="Form+LHP"
                      loadingLabel="Memuat..."
                      iconClassName="w-3.5 h-3.5 text-sky-700"
                      className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-800 transition"
                      title="Unduh Form Pengawasan + LHP (.docx)"
                    />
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

          {/* Pagination Footer */}
          <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-slate-600">
            <div>
              Menampilkan{" "}
              <strong className="text-slate-900">
                {startIdx}–{endIdx}
              </strong>{" "}
              dari <strong className="text-slate-900">{pagination.totalItems}</strong>{" "}
              LHP
            </div>

            {pagination.totalPages > 1 && (
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={pagination.page <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  <ChevronLeft className="w-3.5 h-3.5" />
                  Sebelumnya
                </button>
                <span className="px-2.5 py-1.5 font-bold text-slate-800">
                  Hal. {pagination.page} / {pagination.totalPages}
                </span>
                <button
                  type="button"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() =>
                    setPage((p) => Math.min(pagination.totalPages, p + 1))
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 font-semibold cursor-pointer"
                >
                  Berikutnya
                  <ChevronRight className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
