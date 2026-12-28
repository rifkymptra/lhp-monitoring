"use client";

import { useEffect, useRef, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Loader2,
  RefreshCw,
  Upload,
  X,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { useToast } from "@/components/ToastProvider";
import type { ManageableTeamOption } from "@/components/CalendarAllocationModal";

interface PreviewItem {
  rowNumber: number;
  userId: string;
  username: string;
  userName: string;
  planDate: string;
  note: string | null;
  status: "READY" | "UPDATE_SAME_TEAM" | "CONFLICT_LHP" | "CONFLICT_OTHER_TEAM";
  reason?: string;
}

interface PreviewResult {
  team: { id: string; code: string; name: string };
  month: string;
  summary: {
    totalParsed: number;
    ready: number;
    updateSameTeam: number;
    conflictLhp: number;
    conflictOtherTeam: number;
    invalidRows: number;
  };
  items: PreviewItem[];
  errors: Array<{ rowNumber: number; message: string }>;
}

interface CalendarPlanImportModalProps {
  open: boolean;
  onClose: () => void;
  onImported: () => void;
  teams: ManageableTeamOption[];
  defaultTeamId?: string;
  defaultMonth: string; // YYYY-MM
}

export function CalendarPlanImportModal({
  open,
  onClose,
  onImported,
  teams,
  defaultTeamId,
  defaultMonth,
}: CalendarPlanImportModalProps) {
  const toast = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const manageableTeams = teams.filter((t) => t.canManage);

  const [teamId, setTeamId] = useState(
    defaultTeamId || manageableTeams[0]?.id || ""
  );
  const [month, setMonth] = useState(defaultMonth);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<PreviewResult | null>(null);
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [committing, setCommitting] = useState(false);
  const [downloadingTpl, setDownloadingTpl] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const initialTeam =
      (defaultTeamId &&
        manageableTeams.find((t) => t.id === defaultTeamId)?.id) ||
      manageableTeams[0]?.id ||
      "";
    setTeamId(initialTeam);
    setMonth(defaultMonth);
    setSelectedFile(null);
    setPreview(null);
    setError("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTeamId, defaultMonth]);

  if (!open) return null;

  async function runPreview(file: File, targetTeamId: string, targetMonth: string) {
    if (!targetTeamId || !targetMonth) return;
    setLoadingPreview(true);
    setError("");
    setPreview(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("teamId", targetTeamId);
      fd.append("month", targetMonth);
      fd.append("mode", "preview");

      const res = await fetch("/api/calendar/plans/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membaca file Excel");
        return;
      }
      setPreview(data as PreviewResult);
    } catch {
      setError("Gangguan jaringan saat membaca file Excel");
    } finally {
      setLoadingPreview(false);
    }
  }

  async function handleDownloadTemplate() {
    if (!teamId) return;
    setDownloadingTpl(true);
    setError("");
    try {
      const url = `/api/calendar/plans/import/template?teamId=${encodeURIComponent(
        teamId
      )}&month=${encodeURIComponent(month)}`;
      const res = await fetch(url);
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        setError(err.error || "Gagal mengunduh template Excel");
        return;
      }
      const blob = await res.blob();
      const cd = res.headers.get("content-disposition") || "";
      const match = cd.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || `Template_Jadwal_${month}.xlsx`;
      const objectUrl = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = objectUrl;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(objectUrl);
      toast.success("Template Excel jadwal berhasil diunduh");
    } catch {
      setError("Gagal mengunduh template Excel");
    } finally {
      setDownloadingTpl(false);
    }
  }

  function handleFileChange(file: File | null) {
    setSelectedFile(file);
    setPreview(null);
    setError("");
    if (file) {
      runPreview(file, teamId, month);
    }
  }

  async function handleCommitImport() {
    if (!selectedFile || !preview) return;
    const totalApplicable = preview.summary.ready + preview.summary.updateSameTeam;
    if (totalApplicable === 0) {
      setError("Tidak ada jadwal valid yang dapat disimpan");
      return;
    }

    setCommitting(true);
    setError("");
    try {
      const fd = new FormData();
      fd.append("file", selectedFile);
      fd.append("teamId", teamId);
      fd.append("month", month);
      fd.append("mode", "commit");

      const res = await fetch("/api/calendar/plans/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan jadwal dari Excel");
        return;
      }

      const parts: string[] = [];
      if (data.savedCount > 0) parts.push(`${data.savedCount} jadwal baru`);
      if (data.updatedCount > 0) parts.push(`${data.updatedCount} diperbarui`);
      if (data.skippedCount > 0) parts.push(`${data.skippedCount} bentrok dilewati`);

      toast.success(`Impor jadwal selesai: ${parts.join(" · ")}`);
      onImported();
      onClose();
    } catch {
      setError("Gangguan jaringan saat menyimpan jadwal");
    } finally {
      setCommitting(false);
    }
  }

  const actionableCount = preview
    ? preview.summary.ready + preview.summary.updateSameTeam
    : 0;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-2xl rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]"
      >
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-emerald-700">
              <FileSpreadsheet className="w-3.5 h-3.5" />
              Impor Jadwal Massal (.xlsx)
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
              Tandai Jadwal Pegawai dari Excel
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Unduh template yang sudah berisi daftar anggota tim, isi kolom{" "}
              <strong>tanggal</strong> (mis. <code>1, 15</code> atau{" "}
              <code>2027-01-15</code>) & lokasi opsional, lalu unggah untuk
              pratinjau.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup"
            className="p-1.5 rounded-xl text-slate-400 hover:text-slate-700 hover:bg-slate-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="p-5 overflow-y-auto space-y-4 text-sm">
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700 flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Pilih Tim & Bulan Target */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tim / Kegiatan *
              </label>
              <select
                value={teamId}
                onChange={(e) => {
                  const next = e.target.value;
                  setTeamId(next);
                  if (selectedFile) runPreview(selectedFile, next, month);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              >
                {manageableTeams.map((t) => (
                  <option key={t.id} value={t.id}>
                    [{t.code}] {t.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Bulan Target (untuk angka seperti &quot;1, 15&quot;) *
              </label>
              <input
                type="month"
                value={month}
                onChange={(e) => {
                  const next = e.target.value;
                  setMonth(next);
                  if (selectedFile && /^\d{4}-\d{2}$/.test(next)) {
                    runPreview(selectedFile, teamId, next);
                  }
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold focus:ring-2 focus:ring-emerald-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Langkah 1: Unduh Template & Langkah 2: Unggah */}
          <div className="grid sm:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-slate-800">
                  1. Unduh Template Anggota Tim
                </div>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Sudah terisi otomatis <code>username</code> &amp; nama seluruh
                  anggota tim terpilih.
                </p>
              </div>
              <button
                type="button"
                disabled={downloadingTpl || !teamId}
                onClick={handleDownloadTemplate}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-emerald-300 hover:bg-emerald-50 text-emerald-800 text-xs font-bold disabled:opacity-50 cursor-pointer transition"
              >
                {downloadingTpl ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Download className="w-3.5 h-3.5" />
                )}
                Unduh Template (.xlsx)
              </button>
            </div>

            <div className="rounded-xl border border-dashed border-emerald-300 bg-emerald-50/40 p-3.5 flex flex-col justify-between gap-2.5">
              <div>
                <div className="text-xs font-bold text-emerald-950">
                  2. Unggah Excel untuk Pratinjau
                </div>
                <p className="text-[11px] text-slate-600 mt-0.5 truncate">
                  {selectedFile
                    ? `File: ${selectedFile.name}`
                    : "Data belum disimpan sebelum Anda konfirmasi."}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".xlsx"
                className="hidden"
                onChange={(e) =>
                  handleFileChange(e.target.files?.[0] || null)
                }
              />
              <button
                type="button"
                disabled={loadingPreview || !teamId}
                onClick={() => fileInputRef.current?.click()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold disabled:opacity-50 cursor-pointer transition"
              >
                {loadingPreview ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  <Upload className="w-3.5 h-3.5" />
                )}
                {selectedFile ? "Ganti File Excel" : "Pilih File Excel (.xlsx)"}
              </button>
            </div>
          </div>

          {/* Hasil Pratinjau */}
          {loadingPreview && (
            <div className="py-8 flex items-center justify-center text-xs font-semibold text-slate-500 gap-2">
              <Loader2 className="w-4 h-4 animate-spin text-emerald-700" />
              Membaca file Excel &amp; memeriksa bentrok jadwal...
            </div>
          )}

          {preview && !loadingPreview && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold">
                <span className="px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-800">
                  Siap Ditandai: {preview.summary.ready}
                </span>
                {preview.summary.updateSameTeam > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-sky-100 text-sky-800">
                    Perbarui Catatan: {preview.summary.updateSameTeam}
                  </span>
                )}
                {preview.summary.conflictLhp +
                  preview.summary.conflictOtherTeam >
                  0 && (
                  <span className="px-2.5 py-1 rounded-full bg-amber-100 text-amber-800">
                    Dilewati (Bentrok):{" "}
                    {preview.summary.conflictLhp +
                      preview.summary.conflictOtherTeam}
                  </span>
                )}
                {preview.summary.invalidRows > 0 && (
                  <span className="px-2.5 py-1 rounded-full bg-red-100 text-red-700">
                    Baris Error: {preview.summary.invalidRows}
                  </span>
                )}
              </div>

              {preview.errors.length > 0 && (
                <div className="rounded-xl bg-red-50 border border-red-200 p-3 space-y-1 text-xs text-red-800 max-h-28 overflow-y-auto">
                  <div className="font-bold">Catatan Baris Tidak Valid:</div>
                  {preview.errors.map((err, i) => (
                    <div key={i}>
                      • Baris {err.rowNumber}: {err.message}
                    </div>
                  ))}
                </div>
              )}

              {preview.items.length > 0 && (
                <div className="rounded-xl border border-slate-200 overflow-hidden">
                  <div className="bg-slate-50 px-3 py-2 text-[11px] font-bold text-slate-600 border-b border-slate-200 flex items-center justify-between">
                    <span>
                      Pratinjau Jadwal ({preview.items.length} tanggal)
                    </span>
                    <span className="text-slate-400">
                      Tim: {preview.team.code}
                    </span>
                  </div>
                  <div className="max-h-56 overflow-y-auto divide-y divide-slate-100">
                    {preview.items.map((item, idx) => (
                      <div
                        key={`${item.userId}-${item.planDate}-${idx}`}
                        className="px-3 py-2 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0">
                          <div className="font-bold text-slate-900 truncate">
                            {item.userName}{" "}
                            <span className="font-normal text-slate-400">
                              ({item.username})
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-600">
                            {formatIndonesianDate(item.planDate)}
                            {item.note ? ` · ${item.note}` : ""}
                          </div>
                          {item.reason && (
                            <div className="text-[11px] text-amber-700 mt-0.5">
                              {item.reason}
                            </div>
                          )}
                        </div>
                        <span className="shrink-0">
                          {item.status === "READY" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800">
                              <CheckCircle2 className="w-3 h-3" /> Siap
                            </span>
                          ) : item.status === "UPDATE_SAME_TEAM" ? (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-sky-100 text-sky-800">
                              <RefreshCw className="w-3 h-3" /> Perbarui
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-800">
                              <AlertTriangle className="w-3 h-3" /> Dilewati
                            </span>
                          )}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-100 bg-slate-50/70 flex items-center justify-between gap-2">
          <span className="text-[11px] text-slate-500">
            Jadwal bentrok (LHP / tim lain) otomatis aman &amp; tidak tertimpa.
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={committing || !preview || actionableCount === 0}
              onClick={handleCommitImport}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              {committing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Konfirmasi Simpan ({actionableCount})
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
