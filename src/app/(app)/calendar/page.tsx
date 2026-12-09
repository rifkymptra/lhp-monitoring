"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  FilePlus2,
  Loader2,
  MapPin,
  Users,
  X,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { DownloadButton } from "@/components/DownloadButton";

interface CalendarLhp {
  id: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  teamCode: string;
  teamName: string;
  teamColor: string;
}

interface TeamCalendarLhp extends CalendarLhp {
  userId: string;
  userName: string;
  username: string;
  teamId: string;
  teamFormType?: string;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
  photoCount: number;
}

interface TeamOption {
  id: string;
  code: string;
  name: string;
  color: string;
}

interface CalendarBlock {
  id: string;
  title: string;
  reason: string | null;
  startDate: string;
  endDate: string;
  scope: "GLOBAL" | "TEAM" | "USER";
  blockType: "FULL_BLOCK" | "TEAM_ONLY";
  teamId: string | null;
  teamCode: string | null;
  teamName: string | null;
}

const MONTH_NAMES = [
  "Januari",
  "Februari",
  "Maret",
  "April",
  "Mei",
  "Juni",
  "Juli",
  "Agustus",
  "September",
  "Oktober",
  "November",
  "Desember",
];

const DAY_HEADERS = ["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"];

export default function CalendarPage() {
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Tab: Kalender Saya vs Kalender Tim (khusus Admin, Pimpinan, Ketua Tim)
  const [canMonitor, setCanMonitor] = useState(false);
  const [mode, setMode] = useState<"personal" | "team">("personal");

  // Data Kalender Saya
  const [lhps, setLhps] = useState<CalendarLhp[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [loadingPersonal, setLoadingPersonal] = useState(true);

  // Data Kalender Tim
  const [teamOptions, setTeamOptions] = useState<TeamOption[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [teamLhps, setTeamLhps] = useState<TeamCalendarLhp[]>([]);
  const [teamBlocks, setTeamBlocks] = useState<CalendarBlock[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;

  // Cek hak akses monitor (Admin / Pimpinan / Ketua Tim)
  useEffect(() => {
    fetch("/api/auth/me")
      .then((r) => r.json())
      .then((d) => {
        if (d.user?.canMonitor) {
          setCanMonitor(true);
        }
      })
      .catch(() => {});
  }, []);

  // Load Kalender Saya
  useEffect(() => {
    if (mode !== "personal") return;
    let active = true;
    setLoadingPersonal(true);
    fetch(`/api/calendar?month=${monthKey}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setLhps(data.lhps || []);
        setBlocks(data.blocks || []);
      })
      .finally(() => {
        if (active) setLoadingPersonal(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, mode]);

  // Load Kalender Tim
  useEffect(() => {
    if (mode !== "team" || !canMonitor) return;
    let active = true;
    setLoadingTeam(true);
    const params = new URLSearchParams({ month: monthKey });
    if (selectedTeamId) params.set("teamId", selectedTeamId);

    fetch(`/api/calendar/team?${params.toString()}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setTeamOptions(data.teams || []);
        setTeamLhps(data.lhps || []);
        setTeamBlocks(data.blocks || []);
      })
      .finally(() => {
        if (active) setLoadingTeam(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey, selectedTeamId, mode, canMonitor]);

  // Tutup kartu detail / bottom sheet dengan tombol Escape
  useEffect(() => {
    if (!selectedDate) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSelectedDate(null);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [selectedDate]);

  function prevMonth() {
    if (month === 1) {
      setMonth(12);
      setYear((y) => y - 1);
    } else {
      setMonth((m) => m - 1);
    }
    setSelectedDate(null);
  }

  function nextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDate(null);
  }

  function goToToday() {
    const t = new Date();
    setYear(t.getFullYear());
    setMonth(t.getMonth() + 1);
    setSelectedDate(null);
  }

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const lhpByDate = new Map<string, CalendarLhp>();
  for (const l of lhps) {
    lhpByDate.set(l.taskDate, l);
  }

  const teamLhpsByDate = new Map<string, TeamCalendarLhp[]>();
  for (const tl of teamLhps) {
    const arr = teamLhpsByDate.get(tl.taskDate) || [];
    arr.push(tl);
    teamLhpsByDate.set(tl.taskDate, arr);
  }

  const activeBlocks = mode === "personal" ? blocks : teamBlocks;
  function getBlocksForDate(dateStr: string) {
    return activeBlocks.filter(
      (b) => b.startDate <= dateStr && b.endDate >= dateStr
    );
  }

  const cells: Array<{ day: number | null; dateStr: string | null }> = [];
  for (let i = 0; i < firstWeekday; i++) {
    cells.push({ day: null, dateStr: null });
  }
  for (let d = 1; d <= daysInMonth; d++) {
    const dateStr = `${year}-${String(month).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    cells.push({ day: d, dateStr });
  }

  const selectedLhp = selectedDate ? lhpByDate.get(selectedDate) : undefined;
  const selectedTeamLhps = selectedDate
    ? teamLhpsByDate.get(selectedDate) || []
    : [];
  const selectedBlocks = selectedDate ? getBlocksForDate(selectedDate) : [];
  const selectedTeamOnlyBlock = selectedBlocks.find(
    (b) => b.blockType === "TEAM_ONLY"
  );

  const uniqueEmployeesThisMonth = new Set(teamLhps.map((x) => x.userId)).size;
  const loading = mode === "personal" ? loadingPersonal : loadingTeam;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {mode === "personal"
            ? "Kalender Perjalanan Dinas"
            : "Kalender Tim & Kegiatan"}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {mode === "personal"
            ? "Aturan 1 hari maksimal 1 LHP. Tanggal bertanda kuning memiliki peringatan agenda dari Admin."
            : "Pantau siapa saja yang membuat LHP pada setiap tanggal untuk kegiatan yang Anda kelola."}
        </p>
      </div>

      {/* Mode Switch Tabs (Hanya tampil untuk Admin / Pimpinan / Ketua Tim) */}
      {canMonitor && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-3 shadow-xs">
          <div className="inline-flex items-center gap-1.5 bg-slate-100 p-1 rounded-xl self-start">
            <button
              type="button"
              onClick={() => {
                setMode("personal");
                setSelectedDate(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === "personal"
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <CalendarDays className="w-3.5 h-3.5" />
              Kalender Saya
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("team");
                setSelectedDate(null);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-bold transition cursor-pointer ${
                mode === "team"
                  ? "bg-sky-700 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              Kalender Tim
            </button>
          </div>

          {mode === "team" && (
            <div className="flex flex-wrap items-center gap-3">
              <select
                value={selectedTeamId}
                onChange={(e) => {
                  setSelectedTeamId(e.target.value);
                  setSelectedDate(null);
                }}
                className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800 focus:ring-2 focus:ring-sky-600 focus:outline-none"
              >
                <option value="">Semua Kegiatan yang Anda Pantau</option>
                {teamOptions.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>

              <span className="text-xs font-semibold text-slate-600 bg-slate-50 border border-slate-200 px-3 py-1.5 rounded-xl">
                {teamLhps.length} LHP · {uniqueEmployeesThisMonth} Pegawai
              </span>
            </div>
          )}
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 bg-white px-4 py-3 rounded-2xl border border-slate-200">
        {mode === "personal" ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-600" />
              Sudah ada LHP Anda (terkunci 1/hari)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-400" />
              Peringatan Agenda Admin (tetap boleh buat LHP)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-white border border-slate-300" />
              Kosong / Tersedia
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-600" />
              Ada Pegawai Bertugas / Membuat LHP (klik tanggal untuk lihat
              daftar)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-400" />
              Ada Peringatan Agenda Admin
            </span>
          </>
        )}
      </div>

      {/* Calendar Grid Card (dengan Kontrol Bulan tepat di atas kalender) */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
        <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-slate-200 bg-white">
          <button
            type="button"
            onClick={prevMonth}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
            <span className="hidden sm:inline">Sebelumnya</span>
          </button>

          <div className="flex items-center gap-2">
            <h2 className="text-base sm:text-lg font-bold text-slate-900">
              {MONTH_NAMES[month - 1]} {year}
            </h2>
            <button
              type="button"
              onClick={goToToday}
              className="px-2.5 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 text-sky-800 text-[11px] font-bold cursor-pointer transition"
            >
              Hari Ini
            </button>
          </div>

          <button
            type="button"
            onClick={nextMonth}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer transition"
            aria-label="Bulan berikutnya"
          >
            <span className="hidden sm:inline">Berikutnya</span>
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-7 border-b border-slate-200 bg-slate-50">
          {DAY_HEADERS.map((d) => (
            <div
              key={d}
              className="py-2.5 text-center text-xs font-bold text-slate-500 uppercase tracking-wider"
            >
              {d}
            </div>
          ))}
        </div>

        {loading ? (
          <div className="py-20 flex items-center justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Memuat kalender...
          </div>
        ) : (
          <div className="grid grid-cols-7">
            {cells.map((cell, idx) => {
              if (!cell.day || !cell.dateStr) {
                return (
                  <div
                    key={idx}
                    className="min-h-[84px] sm:min-h-[112px] bg-slate-50/60 border-b border-r border-slate-100"
                  />
                );
              }

              const dayBlocks = getBlocksForDate(cell.dateStr);
              const hasWarning = dayBlocks.length > 0;
              const isSelected = selectedDate === cell.dateStr;

              if (mode === "personal") {
                const lhp = lhpByDate.get(cell.dateStr);
                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => setSelectedDate(cell.dateStr)}
                    className={`min-h-[84px] sm:min-h-[112px] p-1.5 sm:p-2 text-left border-b border-r border-slate-100 flex flex-col justify-between transition cursor-pointer ${
                      isSelected
                        ? "ring-2 ring-inset ring-sky-600 bg-sky-50/40"
                        : lhp
                          ? "bg-sky-50/60 hover:bg-sky-50"
                          : hasWarning
                            ? "bg-amber-50/70 hover:bg-amber-50"
                            : "hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        lhp
                          ? "text-sky-800"
                          : hasWarning
                            ? "text-amber-800"
                            : "text-slate-700"
                      }`}
                    >
                      {cell.day}
                    </span>

                    <div className="space-y-1 mt-1">
                      {lhp && (
                        <div
                          className="text-[10px] font-semibold text-white px-1.5 py-0.5 rounded truncate"
                          style={{ backgroundColor: lhp.teamColor || "#0284c7" }}
                          title={`${lhp.teamCode} - ${lhp.destination}`}
                        >
                          {lhp.teamCode}
                        </div>
                      )}
                      {hasWarning && (
                        <div
                          className="text-[10px] font-semibold bg-amber-500 text-white px-1.5 py-0.5 rounded flex items-center gap-0.5 truncate"
                          title={dayBlocks.map((b) => b.title).join(", ")}
                        >
                          <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">
                            {dayBlocks[0].title}
                            {dayBlocks.length > 1
                              ? ` (+${dayBlocks.length - 1})`
                              : ""}
                          </span>
                        </div>
                      )}
                    </div>
                  </button>
                );
              }

              // MODE KALENDER TIM
              const dayTeamLhps = teamLhpsByDate.get(cell.dateStr) || [];
              const hasTeamLhps = dayTeamLhps.length > 0;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[84px] sm:min-h-[112px] p-1.5 sm:p-2 text-left border-b border-r border-slate-100 flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-inset ring-sky-600 bg-sky-50/60"
                      : hasTeamLhps
                        ? "bg-sky-50/50 hover:bg-sky-50"
                        : hasWarning
                          ? "bg-amber-50/60 hover:bg-amber-50"
                          : "hover:bg-slate-50"
                  }`}
                >
                  <div className="flex items-center justify-between gap-1">
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        hasTeamLhps
                          ? "text-sky-900"
                          : hasWarning
                            ? "text-amber-800"
                            : "text-slate-700"
                      }`}
                    >
                      {cell.day}
                    </span>
                    {hasTeamLhps && (
                      <span className="px-1.5 py-0.5 rounded-full bg-sky-700 text-white text-[9px] sm:text-[10px] font-bold">
                        {dayTeamLhps.length}
                      </span>
                    )}
                  </div>

                  <div className="space-y-0.5 mt-1">
                    {dayTeamLhps.slice(0, 2).map((item) => (
                      <div
                        key={item.id}
                        className="hidden sm:block text-[10px] font-medium px-1.5 py-0.5 rounded text-white truncate"
                        style={{ backgroundColor: item.teamColor || "#0284c7" }}
                        title={`${item.userName} (${item.teamCode} - ${item.destination})`}
                      >
                        {item.userName.split(" ")[0]}
                      </div>
                    ))}
                    {dayTeamLhps.length > 2 && (
                      <div className="hidden sm:block text-[10px] font-bold text-sky-800 px-1">
                        +{dayTeamLhps.length - 2} lainnya
                      </div>
                    )}
                    {hasTeamLhps && (
                      <div className="sm:hidden text-[9px] font-bold text-sky-800 truncate">
                        {dayTeamLhps.length} org
                      </div>
                    )}
                    {hasWarning && (
                      <div
                        className="text-[9px] font-semibold bg-amber-500 text-white px-1 py-0.5 rounded flex items-center gap-0.5 truncate"
                        title={dayBlocks.map((b) => b.title).join(", ")}
                      >
                        <AlertTriangle className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate hidden sm:inline">
                          {dayBlocks[0].title}
                        </span>
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Adaptive Bottom Sheet (HP) / Floating Card Modal (Desktop) */}
      {selectedDate && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4 sipandu-backdrop-in"
          role="dialog"
          aria-modal="true"
          onClick={() => setSelectedDate(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[84vh] sipandu-sheet-in"
          >
            {/* Mobile drag handle */}
            <div className="sm:hidden flex justify-center pt-2.5 pb-0.5">
              <span className="w-10 h-1 rounded-full bg-slate-300" />
            </div>

            {/* Modal / Sheet Header */}
            <div className="px-5 pt-3.5 sm:pt-4 pb-3.5 border-b border-slate-100 flex items-start justify-between gap-3">
              <div>
                <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                  {mode === "personal"
                    ? "Detail Tanggal"
                    : `Kalender Tim · ${selectedTeamLhps.length} LHP`}
                </div>
                <h2 className="text-lg font-bold text-slate-900 leading-snug mt-0.5">
                  {formatIndonesianDate(selectedDate)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setSelectedDate(null)}
                aria-label="Tutup detail tanggal"
                className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Scrollable Body */}
            <div className="p-5 overflow-y-auto space-y-3.5">
              {/* MODE KALENDER SAYA */}
              {mode === "personal" && (
                <>
                  {selectedLhp ? (
                    <div className="rounded-2xl bg-sky-50/80 border border-sky-200 p-4 space-y-3">
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                          style={{
                            backgroundColor: selectedLhp.teamColor || "#0284c7",
                          }}
                        >
                          {selectedLhp.teamCode}
                        </span>
                        <span className="text-xs font-semibold text-sky-900">
                          {selectedLhp.teamName}
                        </span>
                        {selectedLhp.status === "FINAL" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="w-3 h-3" /> Final
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                            <Clock className="w-3 h-3" /> Draft
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {selectedLhp.destination}
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          {selectedLhp.perihal}
                        </p>
                      </div>

                      <div className="text-[11px] text-slate-500">
                        1 tanggal hanya diperbolehkan 1 LHP. Anda dapat membuka
                        atau mengunduh LHP ini di bawah.
                      </div>

                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <Link
                          href={`/lhp/${selectedLhp.id}`}
                          className="flex-1 sm:flex-none inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold shadow-xs transition"
                        >
                          <Eye className="w-3.5 h-3.5" />
                          Buka / Edit LHP
                        </Link>
                        <DownloadButton
                          url={`/api/lhps/${selectedLhp.id}/pdf?mode=lhp`}
                          fallbackFileName={`LHP_${selectedLhp.teamCode}_${selectedLhp.taskDate}.pdf`}
                          label="PDF"
                          loadingLabel="..."
                          iconClassName="w-3.5 h-3.5"
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold shadow-xs transition"
                        />
                        <DownloadButton
                          url={`/api/lhps/${selectedLhp.id}/docx?mode=lhp`}
                          fallbackFileName={`LHP_${selectedLhp.teamCode}_${selectedLhp.taskDate}.docx`}
                          label="Word"
                          loadingLabel="..."
                          iconClassName="w-3.5 h-3.5"
                          className="inline-flex items-center justify-center gap-1 px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-xs font-bold text-sky-800 hover:bg-sky-100 transition"
                        />
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-4 space-y-3 text-center">
                      <p className="text-xs sm:text-sm text-slate-600">
                        Tanggal ini masih kosong dan tersedia untuk pembuatan
                        LHP baru.
                      </p>
                      <Link
                        href={`/lhp/new?date=${selectedDate}${selectedTeamOnlyBlock?.teamId ? `&teamId=${selectedTeamOnlyBlock.teamId}` : ""}`}
                        className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold shadow-sm transition"
                      >
                        <FilePlus2 className="w-4 h-4" />
                        Buat LHP Tanggal Ini
                      </Link>
                    </div>
                  )}

                  {selectedBlocks.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl p-3.5 border bg-amber-50 border-amber-200 text-amber-950 flex items-start gap-2.5"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <div className="text-xs space-y-0.5">
                        <div className="font-bold">
                          Peringatan Agenda:{" "}
                          {b.blockType === "TEAM_ONLY" && b.teamName
                            ? `${b.title} (Prioritas ${b.teamName})`
                            : b.title}
                        </div>
                        {b.reason && (
                          <p className="text-amber-900">{b.reason}</p>
                        )}
                        <p className="text-[11px] text-amber-700">
                          Scope: {b.scope} ({b.startDate} s.d. {b.endDate}) ·
                          Tetap boleh membuat LHP jika mendapat penugasan.
                        </p>
                      </div>
                    </div>
                  ))}
                </>
              )}

              {/* MODE KALENDER TIM */}
              {mode === "team" && (
                <>
                  {selectedBlocks.map((b) => (
                    <div
                      key={b.id}
                      className="rounded-xl p-3.5 border bg-amber-50 border-amber-200 text-amber-950 flex items-start gap-2.5 text-xs"
                    >
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                      <div>
                        <span className="font-bold">
                          Agenda Admin: {b.title}
                        </span>
                        {b.reason ? ` — ${b.reason}` : ""} ({b.scope})
                      </div>
                    </div>
                  ))}

                  {selectedTeamLhps.length === 0 ? (
                    <div className="py-8 text-center space-y-1">
                      <p className="text-sm font-medium text-slate-600">
                        Belum ada LHP pada tanggal ini
                      </p>
                      <p className="text-xs text-slate-400">
                        Belum ada pegawai pada tim yang dipilih yang membuat LHP
                        di tanggal ini.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2.5">
                      {selectedTeamLhps.map((item) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 text-sm">
                                {item.userName}
                              </span>
                              <span
                                className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                style={{
                                  backgroundColor: item.teamColor || "#0284c7",
                                }}
                              >
                                {item.teamCode}
                              </span>
                              {item.status === "FINAL" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 text-sky-700 border border-sky-200">
                                  <CheckCircle2 className="w-3 h-3" /> Final
                                </span>
                              ) : (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                  <Clock className="w-3 h-3" /> Draft
                                </span>
                              )}
                              {item.gpsStatus === "VERIFIED" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                  <MapPin className="w-3 h-3" /> GPS
                                  Terverifikasi
                                </span>
                              ) : item.gpsStatus === "DATE_MISMATCH" ? (
                                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-700 border border-amber-200">
                                  <AlertTriangle className="w-3 h-3" /> Tanggal
                                  Beda
                                </span>
                              ) : (
                                <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 text-slate-600">
                                  Tanpa GPS
                                </span>
                              )}
                            </div>
                            <div className="text-xs font-medium text-slate-800">
                              Tujuan: {item.destination}
                            </div>
                            <div className="text-[11px] text-slate-500 line-clamp-1">
                              {item.perihal} · {item.photoCount} foto
                            </div>
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Link
                              href={`/lhp/${item.id}`}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                            >
                              <Eye className="w-3.5 h-3.5" /> Detail
                            </Link>
                            <DownloadButton
                              url={`/api/lhps/${item.id}/pdf?mode=lhp`}
                              fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.pdf`}
                              label="PDF"
                              loadingLabel="..."
                              iconClassName="w-3.5 h-3.5"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-50 border border-rose-200 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                            />
                            <DownloadButton
                              url={`/api/lhps/${item.id}/docx?mode=lhp`}
                              fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.docx`}
                              label="Word"
                              loadingLabel="..."
                              iconClassName="w-3.5 h-3.5"
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
