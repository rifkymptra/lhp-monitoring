"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ChevronLeft,
  ChevronRight,
  FilePlus2,
  Lock,
  ShieldAlert,
  Loader2,
  Download,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";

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
  const [lhps, setLhps] = useState<CalendarLhp[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;

  useEffect(() => {
    let active = true;
    setLoading(true);
    fetch(`/api/calendar?month=${monthKey}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        setLhps(data.lhps || []);
        setBlocks(data.blocks || []);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [monthKey]);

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

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const lhpByDate = new Map<string, CalendarLhp>();
  for (const l of lhps) {
    lhpByDate.set(l.taskDate, l);
  }

  function getBlocksForDate(dateStr: string) {
    return blocks.filter((b) => b.startDate <= dateStr && b.endDate >= dateStr);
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
  const selectedBlocks = selectedDate ? getBlocksForDate(selectedDate) : [];
  const selectedFullBlock = selectedBlocks.find(
    (b) => b.blockType === "FULL_BLOCK"
  );
  const selectedTeamOnlyBlock = selectedBlocks.find(
    (b) => b.blockType === "TEAM_ONLY"
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Kalender Perjalanan Dinas
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Aturan 1 hari maksimal 1 LHP. Klik tanggal kosong untuk langsung
            membuat LHP.
          </p>
        </div>

        <div className="flex items-center gap-2 bg-white border border-slate-200 rounded-xl p-1 shadow-xs self-start">
          <button
            onClick={prevMonth}
            className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Bulan sebelumnya"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <span className="px-3 text-sm font-bold text-slate-800 min-w-[140px] text-center">
            {MONTH_NAMES[month - 1]} {year}
          </span>
          <button
            onClick={nextMonth}
            className="p-2 rounded-lg hover:bg-slate-100 cursor-pointer"
            aria-label="Bulan berikutnya"
          >
            <ChevronRight className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-4 text-xs font-medium text-slate-600 bg-white px-4 py-3 rounded-2xl border border-slate-200">
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-sky-600" />
          Sudah ada LHP Anda (terkunci 1/hari)
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-rose-500" />
          Diblokir Penuh Admin
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-amber-400" />
          Khusus Kegiatan Tertentu
        </span>
        <span className="flex items-center gap-1.5">
          <span className="w-3 h-3 rounded-sm bg-white border border-slate-300" />
          Tersedia
        </span>
      </div>

      {/* Calendar Grid */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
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
                    className="min-h-[84px] sm:min-h-[104px] bg-slate-50/60 border-b border-r border-slate-100"
                  />
                );
              }

              const lhp = lhpByDate.get(cell.dateStr);
              const dayBlocks = getBlocksForDate(cell.dateStr);
              const hasFullBlock = dayBlocks.some(
                (b) => b.blockType === "FULL_BLOCK"
              );
              const teamOnly = dayBlocks.find(
                (b) => b.blockType === "TEAM_ONLY"
              );
              const isSelected = selectedDate === cell.dateStr;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => setSelectedDate(cell.dateStr)}
                  className={`min-h-[84px] sm:min-h-[104px] p-1.5 sm:p-2 text-left border-b border-r border-slate-100 flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-inset ring-sky-600 bg-sky-50/40"
                      : hasFullBlock
                        ? "bg-rose-50/70 hover:bg-rose-50"
                        : lhp
                          ? "bg-sky-50/60 hover:bg-sky-50"
                          : teamOnly
                            ? "bg-amber-50/60 hover:bg-amber-50"
                            : "hover:bg-slate-50"
                  }`}
                >
                  <span
                    className={`text-xs sm:text-sm font-bold ${
                      hasFullBlock
                        ? "text-rose-700"
                        : lhp
                          ? "text-sky-800"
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
                    {hasFullBlock && (
                      <div className="text-[10px] font-semibold bg-rose-600 text-white px-1.5 py-0.5 rounded flex items-center gap-0.5 truncate">
                        <Lock className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          {dayBlocks.find((b) => b.blockType === "FULL_BLOCK")
                            ?.title || "Diblokir"}
                        </span>
                      </div>
                    )}
                    {!hasFullBlock && teamOnly && (
                      <div className="text-[10px] font-semibold bg-amber-500 text-white px-1.5 py-0.5 rounded truncate">
                        Khusus {teamOnly.teamCode || "Tim"}
                      </div>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Selected Day Inspector */}
      {selectedDate && (
        <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Detail Tanggal Dipilih
              </div>
              <h2 className="text-lg font-bold text-slate-900">
                {formatIndonesianDate(selectedDate)}
              </h2>
            </div>

            {!selectedLhp && !selectedFullBlock && (
              <Link
                href={`/lhp/new?date=${selectedDate}${selectedTeamOnlyBlock?.teamId ? `&teamId=${selectedTeamOnlyBlock.teamId}` : ""}`}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold self-start"
              >
                <FilePlus2 className="w-4 h-4" />
                Buat LHP Tanggal Ini
              </Link>
            )}
          </div>

          {selectedLhp && (
            <div className="rounded-xl bg-sky-50 border border-sky-200 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <div className="text-xs font-bold text-sky-800">
                  Sudah Ada LHP ({selectedLhp.teamName})
                </div>
                <div className="text-sm font-semibold text-slate-900 mt-0.5">
                  {selectedLhp.destination}
                </div>
                <div className="text-xs text-slate-600 mt-0.5">
                  {selectedLhp.perihal} — Tidak dapat membuat LHP kegiatan lain
                  di tanggal ini.
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={`/api/lhps/${selectedLhp.id}/docx`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100"
                >
                  <Download className="w-3.5 h-3.5" /> DOCX
                </a>
                <Link
                  href={`/lhp/${selectedLhp.id}`}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-700 text-white text-xs font-semibold hover:bg-sky-800"
                >
                  Buka LHP
                </Link>
              </div>
            </div>
          )}

          {selectedBlocks.map((b) => (
            <div
              key={b.id}
              className={`rounded-xl p-4 border flex items-start gap-3 ${
                b.blockType === "FULL_BLOCK"
                  ? "bg-rose-50 border-rose-200 text-rose-900"
                  : "bg-amber-50 border-amber-200 text-amber-900"
              }`}
            >
              <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" />
              <div className="text-sm">
                <div className="font-bold">
                  {b.blockType === "FULL_BLOCK"
                    ? `Diblokir Admin: ${b.title}`
                    : `Khusus Kegiatan ${b.teamName || ""}: ${b.title}`}
                </div>
                {b.reason && (
                  <p className="text-xs mt-0.5 opacity-90">{b.reason}</p>
                )}
                <p className="text-[11px] mt-1 opacity-75">
                  Scope: {b.scope} ({b.startDate} s.d. {b.endDate})
                </p>
              </div>
            </div>
          ))}

          {!selectedLhp && selectedBlocks.length === 0 && (
            <p className="text-sm text-slate-500">
              Tanggal ini kosong dan tersedia untuk pembuatan LHP baru.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
