"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  FilePlus2,
  FileStack,
  FileText,
  Loader2,
  Pencil,
  Search,
  Trash2,
  Users,
  X,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { DownloadButton } from "@/components/DownloadButton";
import { useToast } from "@/components/ToastProvider";
import { downloadFileFromPostSafely } from "@/lib/download-client";

const PAGE_SIZE = 10;
const MAX_BATCH_EXPORT = 25;

interface MyLhpItem {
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
  photos: Array<{ id: string }>;
}

interface TeamOption {
  id: string;
  code: string;
  name: string;
  color?: string;
}

interface TeamLhpItem {
  id: string;
  userName: string;
  username: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  photoCount: number;
}

function RekapContent() {
  const toast = useToast();
  const searchParams = useSearchParams();
  const initialTab = searchParams?.get("tab") === "tim" ? "tim" : "saya";
  const initialStatusParam = (searchParams?.get("status") || "").toUpperCase();

  const [canMonitor, setCanMonitor] = useState(false);
  const [activeTab, setActiveTab] = useState<"saya" | "tim">(initialTab);

  // ===== TAB 1: LHP SAYA =====
  const [myLhps, setMyLhps] = useState<MyLhpItem[]>([]);
  const [myTeams, setMyTeams] = useState<TeamOption[]>([]);
  const [mySummary, setMySummary] = useState({ total: 0, final: 0, draft: 0 });
  const [myFilteredIds, setMyFilteredIds] = useState<string[]>([]);
  const [myPagination, setMyPagination] = useState({
    page: 1,
    pageSize: PAGE_SIZE,
    totalItems: 0,
    totalPages: 1,
  });

  const [myPage, setMyPage] = useState(1);
  const [myStatus, setMyStatus] = useState<"ALL" | "FINAL" | "DRAFT">(
    initialStatusParam === "FINAL" || initialStatusParam === "DRAFT"
      ? initialStatusParam
      : "ALL"
  );
  const [myTeamId, setMyTeamId] = useState("");
  const [myMonth, setMyMonth] = useState("");
  const [mySearchInput, setMySearchInput] = useState("");
  const [myDebouncedSearch, setMyDebouncedSearch] = useState("");
  const [myLoading, setMyLoading] = useState(true);
  const [mySelectedIds, setMySelectedIds] = useState<string[]>([]);
  const [exportingMy, setExportingMy] = useState<"pdf" | "docx" | null>(null);

  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [confirmDeleteItem, setConfirmDeleteItem] = useState<MyLhpItem | null>(
    null
  );

  // ===== TAB 2: LHP TIM (Ketua Tim, Pimpinan, Admin) =====
  const [teamOptions, setTeamOptions] = useState<TeamOption[]>([]);
  const [teamItems, setTeamItems] = useState<TeamLhpItem[]>([]);
  const [teamFilterId, setTeamFilterId] = useState("");
  const [teamMonth, setTeamMonth] = useState("");
  const [teamUser, setTeamUser] = useState("");
  const [teamStatus, setTeamStatus] = useState<"ALL" | "FINAL" | "DRAFT">(
    "FINAL"
  );
  const [teamSort, setTeamSort] = useState<
    "date_asc" | "date_desc" | "name_asc"
  >("date_asc");
  const [teamLoading, setTeamLoading] = useState(false);
  const [teamError, setTeamError] = useState("");
  const [teamSelectedIds, setTeamSelectedIds] = useState<string[]>([]);
  const [exportingTeam, setExportingTeam] = useState<"pdf" | "docx" | null>(
    null
  );

  // Cek role pengguna sekali saat mount
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : {}))
      .then((data: { user?: { canMonitor?: boolean } }) => {
        const allowed = Boolean(data.user?.canMonitor);
        setCanMonitor(allowed);
        if (!allowed && activeTab === "tim") {
          setActiveTab("saya");
        }
      })
      .catch(() => {});
  }, [activeTab]);

  // Debounce search LHP Saya
  useEffect(() => {
    const t = setTimeout(() => {
      setMyDebouncedSearch(mySearchInput.trim());
      setMyPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [mySearchInput]);

  // Load LHP Saya
  async function loadMyLhps(targetPage = myPage) {
    setMyLoading(true);
    try {
      const params = new URLSearchParams({
        page: String(targetPage),
        pageSize: String(PAGE_SIZE),
        status: myStatus,
      });
      if (myTeamId) params.set("teamId", myTeamId);
      if (myMonth) params.set("month", myMonth);
      if (myDebouncedSearch) params.set("search", myDebouncedSearch);

      const res = await fetch(`/api/lhps?${params.toString()}`);
      if (res.ok) {
        const data = await res.json();
        setMyLhps(data.lhps || []);
        if (data.summary) setMySummary(data.summary);
        if (data.teams) setMyTeams(data.teams);
        if (Array.isArray(data.filteredIds)) setMyFilteredIds(data.filteredIds);
        if (data.pagination) setMyPagination(data.pagination);
      }
    } finally {
      setMyLoading(false);
    }
  }

  useEffect(() => {
    loadMyLhps(myPage);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [myPage, myStatus, myTeamId, myMonth, myDebouncedSearch]);

  // Load LHP Tim saat tab Tim dibuka
  useEffect(() => {
    if (activeTab !== "tim" || !canMonitor) return;
    let active = true;
    setTeamLoading(true);
    const params = new URLSearchParams();
    if (teamFilterId) params.set("teamId", teamFilterId);
    if (teamMonth) params.set("month", teamMonth);

    fetch(`/api/monitoring?${params.toString()}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Gagal memuat rekap tim");
        return d;
      })
      .then((data) => {
        if (!active) return;
        setTeamOptions(data.teams || []);
        setTeamItems(data.items || []);
        setTeamSelectedIds([]);
        setTeamError("");
      })
      .catch((err) => {
        if (active) setTeamError(err.message);
      })
      .finally(() => {
        if (active) setTeamLoading(false);
      });

    return () => {
      active = false;
    };
  }, [activeTab, canMonitor, teamFilterId, teamMonth]);

  // Helpers Tab 1 (LHP Saya)
  const myHasFilter =
    myStatus !== "ALL" ||
    Boolean(myTeamId) ||
    Boolean(myMonth) ||
    Boolean(myDebouncedSearch);

  function resetMyFilters() {
    setMyStatus("ALL");
    setMyTeamId("");
    setMyMonth("");
    setMySearchInput("");
    setMyDebouncedSearch("");
    setMySelectedIds([]);
    setMyPage(1);
  }

  function toggleMySelect(id: string) {
    setMySelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_BATCH_EXPORT) {
        toast.warning(
          `Maksimal ${MAX_BATCH_EXPORT} LHP per file`,
          "Bagi menjadi beberapa kali unduhan untuk menggabungkan lebih dari 25 LHP."
        );
        return prev;
      }
      return [...prev, id];
    });
  }

  function handleSelectAllMy() {
    if (myFilteredIds.length === 0) return;
    if (
      mySelectedIds.length === myFilteredIds.length &&
      myFilteredIds.every((id) => mySelectedIds.includes(id))
    ) {
      setMySelectedIds([]);
      return;
    }
    setMySelectedIds(myFilteredIds);
    if (myPagination.totalItems > MAX_BATCH_EXPORT) {
      toast.info(
        `${MAX_BATCH_EXPORT} LHP pertama terpilih`,
        `Total hasil filter ${myPagination.totalItems} LHP (maksimal ${MAX_BATCH_EXPORT} LHP per file gabungan).`
      );
    }
  }

  async function handleExportMyBatch(format: "pdf" | "docx") {
    if (mySelectedIds.length === 0 || exportingMy) return;
    setExportingMy(format);
    try {
      const selectedTeam = myTeams.find((t) => t.id === myTeamId);
      const label = [selectedTeam?.code || "SAYA", myMonth || ""]
        .filter(Boolean)
        .join("_");
      const url =
        format === "pdf" ? "/api/lhps/batch-pdf" : "/api/lhps/batch-docx";
      const ext = format === "pdf" ? "pdf" : "docx";
      const res = await downloadFileFromPostSafely(
        url,
        { lhpIds: mySelectedIds, label },
        `REKAP_LHP_${label || "SAYA"}_${mySelectedIds.length}LHP.${ext}`
      );
      if (res.ok) {
        toast.success(
          `Gabungan ${mySelectedIds.length} LHP berhasil diunduh!`,
          res.fileName
        );
      } else {
        toast.error(
          "Gagal mengunduh gabungan LHP",
          res.error || "Silakan coba lagi."
        );
      }
    } finally {
      setExportingMy(null);
    }
  }

  async function executeDeleteMyLhp() {
    if (!confirmDeleteItem) return;
    const id = confirmDeleteItem.id;
    setDeletingId(id);
    try {
      const res = await fetch(`/api/lhps/${id}`, { method: "DELETE" });
      if (res.ok) {
        setMySelectedIds((prev) => prev.filter((x) => x !== id));
        toast.success("LHP dihapus", "Laporan perjalanan dinas telah dihapus.");
        await loadMyLhps(myPage);
      } else {
        toast.error("Gagal menghapus LHP.");
      }
    } finally {
      setDeletingId(null);
      setConfirmDeleteItem(null);
    }
  }

  // Helpers Tab 2 (LHP Tim)
  const uniqueTeamUsers = useMemo(() => {
    const map = new Map<string, string>();
    for (const item of teamItems) {
      if (!map.has(item.username)) map.set(item.username, item.userName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1]));
  }, [teamItems]);

  const filteredTeamItems = useMemo(() => {
    const list = teamItems.filter((item) => {
      if (teamStatus !== "ALL" && item.status !== teamStatus) return false;
      if (teamUser && item.username !== teamUser) return false;
      return true;
    });
    return [...list].sort((a, b) => {
      if (teamSort === "date_asc") {
        return (
          a.taskDate.localeCompare(b.taskDate) ||
          a.userName.localeCompare(b.userName)
        );
      }
      if (teamSort === "date_desc") {
        return (
          b.taskDate.localeCompare(a.taskDate) ||
          a.userName.localeCompare(b.userName)
        );
      }
      return (
        a.userName.localeCompare(b.userName) ||
        a.taskDate.localeCompare(b.taskDate)
      );
    });
  }, [teamItems, teamStatus, teamUser, teamSort]);

  const visibleTeamSelectedIds = useMemo(() => {
    const visibleSet = new Set(filteredTeamItems.map((i) => i.id));
    return teamSelectedIds.filter((id) => visibleSet.has(id));
  }, [filteredTeamItems, teamSelectedIds]);

  function toggleTeamSelect(id: string) {
    setTeamSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= MAX_BATCH_EXPORT) {
        toast.warning(
          `Maksimal ${MAX_BATCH_EXPORT} LHP per file`,
          "Bagi menjadi beberapa kali unduhan jika ingin mengekspor lebih dari 25 LHP."
        );
        return prev;
      }
      return [...prev, id];
    });
  }

  function handleSelectAllTeam() {
    if (filteredTeamItems.length === 0) return;
    const cap = Math.min(filteredTeamItems.length, MAX_BATCH_EXPORT);
    if (visibleTeamSelectedIds.length > 0 && visibleTeamSelectedIds.length === cap) {
      setTeamSelectedIds([]);
      return;
    }
    setTeamSelectedIds(filteredTeamItems.slice(0, MAX_BATCH_EXPORT).map((i) => i.id));
    if (filteredTeamItems.length > MAX_BATCH_EXPORT) {
      toast.info(
        `${MAX_BATCH_EXPORT} LHP pertama dipilih`,
        `Total ada ${filteredTeamItems.length} LHP; maksimal ${MAX_BATCH_EXPORT} LHP per 1 file gabungan.`
      );
    }
  }

  async function handleExportTeamBatch(format: "pdf" | "docx") {
    if (visibleTeamSelectedIds.length === 0 || exportingTeam) return;
    const orderedIds = filteredTeamItems
      .filter((i) => visibleTeamSelectedIds.includes(i.id))
      .map((i) => i.id);

    const selectedTeam = teamOptions.find((t) => t.id === teamFilterId);
    const label = [selectedTeam?.code || "TIM", teamMonth || ""]
      .filter(Boolean)
      .join("_");

    setExportingTeam(format);
    try {
      const url =
        format === "pdf" ? "/api/lhps/batch-pdf" : "/api/lhps/batch-docx";
      const ext = format === "pdf" ? "pdf" : "docx";
      const res = await downloadFileFromPostSafely(
        url,
        { lhpIds: orderedIds, label },
        `REKAP_LHP_${label || "TIM"}_${orderedIds.length}LHP.${ext}`
      );
      if (res.ok) {
        toast.success(
          `Rekap ${orderedIds.length} LHP berhasil diunduh!`,
          res.fileName
        );
      } else {
        toast.error(
          "Gagal mengunduh rekap gabungan",
          res.error || "Silakan coba lagi."
        );
      }
    } finally {
      setExportingTeam(null);
    }
  }

  const startIdx =
    myPagination.totalItems === 0
      ? 0
      : (myPagination.page - 1) * myPagination.pageSize + 1;
  const endIdx = Math.min(
    myPagination.page * myPagination.pageSize,
    myPagination.totalItems
  );

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmDeleteItem)}
        title="Hapus LHP Ini?"
        description={
          confirmDeleteItem
            ? `LHP tanggal ${formatIndonesianDate(confirmDeleteItem.taskDate)} (${confirmDeleteItem.destination}) akan dihapus permanen. Yakin ingin menghapus?`
            : ""
        }
        confirmLabel="Ya, Hapus LHP"
        variant="danger"
        loading={Boolean(deletingId)}
        onConfirm={executeDeleteMyLhp}
        onCancel={() => setConfirmDeleteItem(null)}
      />

      {/* Header + Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <FileStack className="w-6 h-6 text-sky-700" />
            Rekap &amp; Ekspor LHP
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola daftar LHP per kegiatan, unduh satuan, atau gabungkan banyak
            LHP sekaligus ke dalam 1 file PDF / Word.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-center">
          {canMonitor && (
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              <button
                type="button"
                onClick={() => setActiveTab("saya")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === "saya"
                    ? "bg-white text-slate-900 shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <FileText className="w-3.5 h-3.5 text-sky-700" />
                LHP Saya
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("tim")}
                className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                  activeTab === "tim"
                    ? "bg-sky-700 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                <Users className="w-3.5 h-3.5" />
                LHP Tim
              </button>
            </div>
          )}
          <Link
            href="/lhp/new"
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold shadow-xs transition"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP
          </Link>
        </div>
      </div>

      {/* ==================== TAB 1: LHP SAYA ==================== */}
      {activeTab === "saya" && (
        <div className="space-y-4">
          {/* Ringkasan Mini */}
          <div className="grid grid-cols-3 gap-3">
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">
                Total LHP
              </div>
              <div className="text-xl font-bold text-slate-900 mt-0.5">
                {mySummary.total}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Final</div>
              <div className="text-xl font-bold text-sky-700 mt-0.5">
                {mySummary.final}
              </div>
            </div>
            <div className="bg-white rounded-2xl border border-slate-200 p-3.5 shadow-xs">
              <div className="text-[11px] font-medium text-slate-500">Draft</div>
              <div className="text-xl font-bold text-amber-600 mt-0.5">
                {mySummary.draft}
              </div>
            </div>
          </div>

          {/* Filter Bar */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="grid sm:grid-cols-12 gap-2.5">
              <div className="sm:col-span-5 relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={mySearchInput}
                  onChange={(e) => setMySearchInput(e.target.value)}
                  placeholder="Cari tujuan, desa, perihal, atau tim..."
                  className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
                />
              </div>
              <div className="sm:col-span-4">
                <select
                  value={myTeamId}
                  onChange={(e) => {
                    setMyTeamId(e.target.value);
                    setMySelectedIds([]);
                    setMyPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:ring-2 focus:ring-sky-600 focus:outline-none"
                >
                  <option value="">Semua Kegiatan</option>
                  {myTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      [{t.code}] {t.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="sm:col-span-3">
                <input
                  type="month"
                  value={myMonth}
                  onChange={(e) => {
                    setMyMonth(e.target.value);
                    setMySelectedIds([]);
                    setMyPage(1);
                  }}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                {(["ALL", "FINAL", "DRAFT"] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setMyStatus(st);
                      setMySelectedIds([]);
                      setMyPage(1);
                    }}
                    className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
                      myStatus === st
                        ? "bg-slate-900 text-white"
                        : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                    }`}
                  >
                    {st === "ALL" ? "Semua" : st === "FINAL" ? "Final" : "Draft"}
                  </button>
                ))}
              </div>
              {myHasFilter && (
                <button
                  type="button"
                  onClick={resetMyFilters}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-rose-600 hover:underline cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" /> Reset Filter
                </button>
              )}
            </div>
          </div>

          {/* Batch Export Banner */}
          {myLhps.length > 0 && (
            <div
              className={`rounded-2xl border-2 p-4 flex flex-col md:flex-row md:items-center justify-between gap-3 transition ${
                mySelectedIds.length > 0
                  ? "border-sky-300 bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 shadow-xs"
                  : "border-slate-200 bg-white"
              }`}
            >
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={handleSelectAllMy}
                    className="inline-flex items-center gap-1.5 text-xs sm:text-sm font-bold text-sky-800 hover:underline cursor-pointer"
                  >
                    <FileStack className="w-4 h-4 text-sky-700" />
                    {mySelectedIds.length > 0 &&
                    mySelectedIds.length === myFilteredIds.length
                      ? "Batal Pilih Semua"
                      : `Pilih Semua Hasil Filter (${myFilteredIds.length} LHP)`}
                  </button>
                  {mySelectedIds.length > 0 && (
                    <>
                      <span className="px-2.5 py-0.5 rounded-full bg-sky-700 text-white text-xs font-bold">
                        {mySelectedIds.length} dipilih
                      </span>
                      <button
                        type="button"
                        onClick={() => setMySelectedIds([])}
                        className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                      >
                        Kosongkan
                      </button>
                    </>
                  )}
                </div>
                <p className="text-xs text-slate-500">
                  Pilih kegiatan di atas lalu centang LHP yang ingin digabung ke
                  1 file (maksimal {MAX_BATCH_EXPORT} LHP/file, lembar LHP saja).
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={mySelectedIds.length === 0 || exportingMy !== null}
                  onClick={() => handleExportMyBatch("pdf")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-45 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  {exportingMy === "pdf" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {exportingMy === "pdf"
                    ? "Menggabungkan..."
                    : `PDF Gabungan (${mySelectedIds.length})`}
                </button>
                <button
                  type="button"
                  disabled={mySelectedIds.length === 0 || exportingMy !== null}
                  onClick={() => handleExportMyBatch("docx")}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-45 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                >
                  {exportingMy === "docx" ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Download className="w-4 h-4" />
                  )}
                  {exportingMy === "docx"
                    ? "Menggabungkan..."
                    : `Word Gabungan (${mySelectedIds.length})`}
                </button>
              </div>
            </div>
          )}

          {/* List LHP Saya */}
          {myLoading ? (
            <div className="flex items-center justify-center py-16 text-slate-400">
              <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat daftar
              LHP...
            </div>
          ) : myLhps.length === 0 ? (
            <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
              <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
              <h3 className="font-semibold text-slate-800">
                {myHasFilter
                  ? "Tidak ada LHP yang cocok dengan filter"
                  : "Belum ada LHP"}
              </h3>
              <p className="text-sm text-slate-500 mt-1 mb-5">
                {myHasFilter
                  ? "Coba ubah filter kegiatan/bulan atau reset filter."
                  : "Klik Buat LHP untuk membuat laporan perjalanan dinas pertama Anda."}
              </p>
              {myHasFilter ? (
                <button
                  type="button"
                  onClick={resetMyFilters}
                  className="px-4 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-sm font-semibold cursor-pointer"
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
              <div className="grid gap-3">
                {myLhps.map((item) => {
                  const checked = mySelectedIds.includes(item.id);
                  return (
                    <div
                      key={item.id}
                      className={`rounded-2xl border p-4 shadow-xs transition flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                        checked
                          ? "bg-sky-50/45 border-sky-400 ring-1 ring-sky-200"
                          : "bg-white border-slate-200 hover:border-sky-300"
                      }`}
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <button
                          type="button"
                          onClick={() => toggleMySelect(item.id)}
                          aria-label={`Pilih LHP ${item.destination}`}
                          className={`mt-1 w-5 h-5 rounded-md border-2 flex items-center justify-center shrink-0 transition cursor-pointer ${
                            checked
                              ? "bg-sky-700 border-sky-700 text-white"
                              : "bg-white border-slate-300 hover:border-sky-500 text-transparent"
                          }`}
                        >
                          <Check className="w-3.5 h-3.5" />
                        </button>
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span
                              className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                              style={{
                                backgroundColor: item.teamColor || "#0284c7",
                              }}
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
                            {item.perihal} · {item.photos.length} foto
                            dokumentasi
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <DownloadButton
                          url={`/api/lhps/${item.id}/pdf?mode=lhp`}
                          fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.pdf`}
                          label="PDF"
                          loadingLabel="..."
                          iconClassName="w-3.5 h-3.5 text-rose-600"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-slate-700 transition"
                          title="Unduh LHP Saja (.pdf)"
                        />
                        <DownloadButton
                          url={`/api/lhps/${item.id}/docx?mode=lhp`}
                          fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.docx`}
                          label="Word"
                          loadingLabel="..."
                          iconClassName="w-3.5 h-3.5 text-sky-700"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 transition"
                          title="Unduh LHP Saja (.docx)"
                        />
                        {(item.teamFormType === "SPKRT_2027" ||
                          item.teamFormType === "CUSTOM_BUILDER") && (
                          <DownloadButton
                            url={`/api/lhps/${item.id}/pdf?mode=full`}
                            fallbackFileName={`FORM_DAN_LHP_${item.teamCode}_${item.taskDate}.pdf`}
                            label="Form+LHP"
                            loadingLabel="..."
                            iconClassName="w-3.5 h-3.5 text-sky-700"
                            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 hover:bg-sky-100 text-xs font-bold text-sky-800 transition"
                            title="Unduh Form Pengawasan + LHP (.pdf)"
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
                          type="button"
                          onClick={() => setConfirmDeleteItem(item)}
                          disabled={deletingId === item.id}
                          className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition cursor-pointer"
                          title="Hapus LHP"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Pagination */}
              {myPagination.totalItems > 0 && (
                <div className="bg-white rounded-2xl border border-slate-200 px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-xs">
                  <div className="text-xs text-slate-500">
                    Menampilkan{" "}
                    <span className="font-bold text-slate-800">
                      {startIdx}–{endIdx}
                    </span>{" "}
                    dari{" "}
                    <span className="font-bold text-slate-800">
                      {myPagination.totalItems}
                    </span>{" "}
                    LHP
                  </div>
                  {myPagination.totalPages > 1 && (
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={myPagination.page <= 1}
                        onClick={() =>
                          setMyPage((p) => Math.max(1, p - 1))
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        <ChevronLeft className="w-3.5 h-3.5" /> Sebelumnya
                      </button>
                      <span className="px-3 py-1.5 rounded-xl bg-slate-100 text-xs font-bold text-slate-700">
                        Hal. {myPagination.page} / {myPagination.totalPages}
                      </span>
                      <button
                        type="button"
                        disabled={myPagination.page >= myPagination.totalPages}
                        onClick={() =>
                          setMyPage((p) =>
                            Math.min(myPagination.totalPages, p + 1)
                          )
                        }
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 disabled:opacity-40 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        Berikutnya <ChevronRight className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 2: LHP TIM ==================== */}
      {activeTab === "tim" && canMonitor && (
        <div className="space-y-4">
          {teamError && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
              {teamError}
            </div>
          )}

          {/* Filter Tim */}
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid sm:grid-cols-2 lg:grid-cols-5 gap-3">
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Tim / Kegiatan
              </label>
              <select
                value={teamFilterId}
                onChange={(e) => setTeamFilterId(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">Semua Tim</option>
                {teamOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Bulan
              </label>
              <input
                type="month"
                value={teamMonth}
                onChange={(e) => setTeamMonth(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Pegawai
              </label>
              <select
                value={teamUser}
                onChange={(e) => setTeamUser(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="">
                  Semua Pegawai ({uniqueTeamUsers.length})
                </option>
                {uniqueTeamUsers.map(([uname, name]) => (
                  <option key={uname} value={uname}>
                    {name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Status LHP
              </label>
              <select
                value={teamStatus}
                onChange={(e) =>
                  setTeamStatus(e.target.value as "ALL" | "FINAL" | "DRAFT")
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="FINAL">Final Saja (Disarankan)</option>
                <option value="ALL">Semua (Final &amp; Draft)</option>
                <option value="DRAFT">Draft Saja</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold text-slate-600 mb-1">
                Urutan di Dokumen
              </label>
              <select
                value={teamSort}
                onChange={(e) =>
                  setTeamSort(
                    e.target.value as "date_asc" | "date_desc" | "name_asc"
                  )
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="date_asc">Tanggal Terlama → Terbaru</option>
                <option value="date_desc">Tanggal Terbaru → Terlama</option>
                <option value="name_asc">Nama Pegawai (A–Z)</option>
              </select>
            </div>
          </div>

          {/* Batch Export Banner Tim */}
          <div className="rounded-2xl border-2 border-sky-200 bg-gradient-to-r from-sky-50 via-white to-emerald-50/70 p-4 sm:p-5 flex flex-col md:flex-row md:items-center justify-between gap-4 shadow-xs">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-bold text-slate-900 flex items-center gap-1.5">
                  <FileStack className="w-4 h-4 text-sky-700" />
                  Ekspor Gabungan LHP Tim
                </h2>
                <span className="px-2.5 py-0.5 rounded-full bg-sky-100 text-sky-900 text-xs font-bold">
                  {visibleTeamSelectedIds.length} / {filteredTeamItems.length}{" "}
                  LHP dipilih
                </span>
              </div>
              <p className="text-xs text-slate-600">
                Centang LHP anggota yang ingin digabung (maksimal{" "}
                <strong>{MAX_BATCH_EXPORT} LHP per file</strong>). Setiap LHP
                otomatis mulai di halaman baru (lembar LHP saja).
              </p>
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={handleSelectAllTeam}
                  disabled={filteredTeamItems.length === 0}
                  className="text-xs font-bold text-sky-700 hover:underline disabled:opacity-40 cursor-pointer"
                >
                  {visibleTeamSelectedIds.length > 0 &&
                  visibleTeamSelectedIds.length ===
                    Math.min(filteredTeamItems.length, MAX_BATCH_EXPORT)
                    ? "Batal Pilih Semua"
                    : `Pilih Semua (${Math.min(filteredTeamItems.length, MAX_BATCH_EXPORT)} LHP)`}
                </button>
                {visibleTeamSelectedIds.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setTeamSelectedIds([])}
                    className="text-xs font-semibold text-slate-500 hover:text-slate-800 cursor-pointer"
                  >
                    Kosongkan Pilihan
                  </button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={
                  visibleTeamSelectedIds.length === 0 || exportingTeam !== null
                }
                onClick={() => handleExportTeamBatch("pdf")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
              >
                {exportingTeam === "pdf" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {exportingTeam === "pdf"
                  ? "Menggabungkan PDF..."
                  : `Unduh PDF Gabungan (${visibleTeamSelectedIds.length})`}
              </button>
              <button
                type="button"
                disabled={
                  visibleTeamSelectedIds.length === 0 || exportingTeam !== null
                }
                onClick={() => handleExportTeamBatch("docx")}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-sm transition cursor-pointer"
              >
                {exportingTeam === "docx" ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Download className="w-4 h-4" />
                )}
                {exportingTeam === "docx"
                  ? "Menggabungkan Word..."
                  : `Unduh Word Gabungan (${visibleTeamSelectedIds.length})`}
              </button>
            </div>
          </div>

          {/* Checklist Table Tim */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
            {teamLoading ? (
              <div className="py-16 flex justify-center text-slate-400">
                <Loader2 className="w-5 h-5 animate-spin mr-2" /> Memuat rekap
                tim...
              </div>
            ) : filteredTeamItems.length === 0 ? (
              <div className="py-12 text-center text-sm text-slate-500">
                Tidak ada LHP tim yang cocok dengan filter saat ini.
              </div>
            ) : (
              <table className="w-full text-sm">
                <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-500 uppercase">
                  <tr>
                    <th className="px-4 py-3 w-11">
                      <button
                        type="button"
                        onClick={handleSelectAllTeam}
                        title="Pilih Semua"
                        className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition cursor-pointer ${
                          visibleTeamSelectedIds.length > 0 &&
                          visibleTeamSelectedIds.length ===
                            Math.min(filteredTeamItems.length, MAX_BATCH_EXPORT)
                            ? "bg-sky-700 border-sky-700 text-white"
                            : "bg-white border-slate-300 text-transparent"
                        }`}
                      >
                        <Check className="w-3.5 h-3.5" />
                      </button>
                    </th>
                    <th className="px-4 py-3">Tanggal &amp; Pegawai</th>
                    <th className="px-4 py-3">Kegiatan &amp; Tujuan</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3 text-right">Unduh Satuan</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {filteredTeamItems.map((item) => {
                    const checked = visibleTeamSelectedIds.includes(item.id);
                    return (
                      <tr
                        key={item.id}
                        className={`transition ${
                          checked ? "bg-sky-50/60" : "hover:bg-slate-50/70"
                        }`}
                      >
                        <td className="px-4 py-3">
                          <button
                            type="button"
                            onClick={() => toggleTeamSelect(item.id)}
                            aria-label={`Pilih LHP ${item.userName}`}
                            className={`w-5 h-5 rounded-md border-2 flex items-center justify-center transition cursor-pointer ${
                              checked
                                ? "bg-sky-700 border-sky-700 text-white"
                                : "bg-white border-slate-300 hover:border-sky-500 text-transparent"
                            }`}
                          >
                            <Check className="w-3.5 h-3.5" />
                          </button>
                        </td>
                        <td
                          onClick={() => toggleTeamSelect(item.id)}
                          className="px-4 py-3 cursor-pointer"
                        >
                          <div className="font-semibold text-slate-900">
                            {item.userName}
                          </div>
                          <div className="text-xs text-slate-500">
                            {formatIndonesianDate(item.taskDate)}
                          </div>
                        </td>
                        <td
                          onClick={() => toggleTeamSelect(item.id)}
                          className="px-4 py-3 cursor-pointer"
                        >
                          <span
                            className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold text-white mb-1"
                            style={{ backgroundColor: item.teamColor }}
                          >
                            {item.teamCode}
                          </span>
                          <div className="font-medium text-slate-800">
                            {item.destination}
                          </div>
                          <div className="text-xs text-slate-400">
                            {item.photoCount} foto dokumentasi
                          </div>
                        </td>
                        <td className="px-4 py-3">
                          {item.status === "FINAL" ? (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Final
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                              Draft
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <Link
                              href={`/lhp/${item.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="w-3.5 h-3.5" /> Detail
                            </Link>
                            <DownloadButton
                              url={`/api/lhps/${item.id}/pdf?mode=lhp`}
                              fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.pdf`}
                              label="PDF"
                              loadingLabel="..."
                              iconClassName="w-3.5 h-3.5"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            />
                            <DownloadButton
                              url={`/api/lhps/${item.id}/docx?mode=lhp`}
                              fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.docx`}
                              label="Word"
                              loadingLabel="..."
                              iconClassName="w-3.5 h-3.5"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-sky-200 bg-sky-50 text-xs font-semibold text-sky-700 hover:bg-sky-100"
                            />
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function RekapPage() {
  return (
    <Suspense
      fallback={
        <div className="py-16 flex justify-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      }
    >
      <RekapContent />
    </Suspense>
  );
}
