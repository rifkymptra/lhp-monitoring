"use client";

import { useEffect, useState } from "react";
import { CalendarRange, Check, Loader2, Users, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

export interface ManageableTeamOption {
  id: string;
  code: string;
  name: string;
  color: string;
  canManage: boolean;
}

export interface TeamMemberBrief {
  userId: string;
  name: string;
  username: string;
  teamRole: string;
}

interface CalendarAllocationModalProps {
  open: boolean;
  onClose: () => void;
  onCreated: () => void;
  teams: ManageableTeamOption[];
  teamMembersByTeam: Record<string, TeamMemberBrief[]>;
  defaultTeamId?: string;
  defaultYear: number;
  defaultMonth: number; // 1-12
}

export function CalendarAllocationModal({
  open,
  onClose,
  onCreated,
  teams,
  teamMembersByTeam,
  defaultTeamId,
  defaultYear,
  defaultMonth,
}: CalendarAllocationModalProps) {
  const toast = useToast();
  const manageableTeams = teams.filter((t) => t.canManage);

  const lastDayOfMonth = new Date(defaultYear, defaultMonth, 0).getDate();
  const defaultStart = `${defaultYear}-${String(defaultMonth).padStart(2, "0")}-${String(
    Math.max(1, lastDayOfMonth - 6)
  ).padStart(2, "0")}`;
  const defaultEnd = `${defaultYear}-${String(defaultMonth).padStart(2, "0")}-${String(
    lastDayOfMonth
  ).padStart(2, "0")}`;

  const [teamId, setTeamId] = useState(
    defaultTeamId || manageableTeams[0]?.id || ""
  );
  const [title, setTitle] = useState("");
  const [startDate, setStartDate] = useState(defaultStart);
  const [endDate, setEndDate] = useState(defaultEnd);
  const [targetCount, setTargetCount] = useState(1);
  const [repeatMonths, setRepeatMonths] = useState(1);
  const [note, setNote] = useState("");
  const [applyToAllMembers, setApplyToAllMembers] = useState(true);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open) return;
    const initialTeam =
      (defaultTeamId &&
        manageableTeams.find((t) => t.id === defaultTeamId)?.id) ||
      manageableTeams[0]?.id ||
      "";
    setTeamId(initialTeam);
    const chosen = manageableTeams.find((t) => t.id === initialTeam);
    setTitle(chosen ? `Alokasi Lapangan ${chosen.code}` : "");
    setStartDate(defaultStart);
    setEndDate(defaultEnd);
    setTargetCount(1);
    setRepeatMonths(1);
    setNote("");
    setApplyToAllMembers(true);
    setSelectedUserIds([]);
    setError("");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, defaultTeamId, defaultYear, defaultMonth]);

  if (!open) return null;

  const currentMembers = teamMembersByTeam[teamId] || [];

  function handleTeamSelect(nextTeamId: string) {
    setTeamId(nextTeamId);
    setSelectedUserIds([]);
    const chosen = manageableTeams.find((t) => t.id === nextTeamId);
    if (chosen && (!title.trim() || title.startsWith("Alokasi Lapangan "))) {
      setTitle(`Alokasi Lapangan ${chosen.code}`);
    }
  }

  function toggleUser(uid: string) {
    setSelectedUserIds((prev) =>
      prev.includes(uid) ? prev.filter((x) => x !== uid) : [...prev, uid]
    );
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!teamId) {
      setError("Pilih tim/kegiatan terlebih dahulu");
      return;
    }
    if (!title.trim()) {
      setError("Judul alokasi wajib diisi");
      return;
    }
    if (endDate < startDate) {
      setError("Tanggal selesai tidak boleh lebih awal dari tanggal mulai");
      return;
    }
    if (!applyToAllMembers && selectedUserIds.length === 0) {
      setError("Pilih minimal 1 pegawai atau pilih Semua Anggota Tim");
      return;
    }

    setSaving(true);
    try {
      const res = await fetch("/api/calendar/allocations", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId,
          title: title.trim(),
          startDate,
          endDate,
          targetCount,
          note: note.trim() || null,
          applyToAllMembers,
          userIds: applyToAllMembers ? [] : selectedUserIds,
          repeatMonths,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan alokasi kegiatan");
        return;
      }
      toast.success(
        repeatMonths > 1
          ? `Alokasi kegiatan berhasil dibuat untuk ${data.createdCount} bulan`
          : "Alokasi rentang kegiatan berhasil disimpan"
      );
      onCreated();
      onClose();
    } catch {
      setError("Terjadi gangguan jaringan saat menyimpan alokasi");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-900/50 backdrop-blur-[2px] sm:p-4"
      role="dialog"
      aria-modal="true"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden flex flex-col max-h-[88vh]"
      >
        <div className="px-5 py-4 border-b border-slate-100 flex items-start justify-between gap-3">
          <div>
            <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-700">
              <CalendarRange className="w-3.5 h-3.5" />
              Alokasi Rentang Kegiatan
            </div>
            <h2 className="text-base sm:text-lg font-bold text-slate-900 mt-0.5">
              Buat Jendela Jadwal & Kuota LHP
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Contoh: KSA 1 minggu akhir bulan (1 LHP), atau kegiatan lain (1, 2,
              3+ LHP). Pegawai memilih tanggal kosong di dalam rentang ini.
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

        <form
          onSubmit={handleSubmit}
          className="p-5 overflow-y-auto space-y-4 text-sm"
        >
          {error && (
            <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2.5 text-xs font-medium text-red-700">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Tim / Kegiatan *
            </label>
            <select
              value={teamId}
              onChange={(e) => handleTeamSelect(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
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
              Nama / Keterangan Alokasi *
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Contoh: Lapangan KSA Bulanan / Pengawasan SPKRT"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Mulai *
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  setStartDate(e.target.value);
                  if (e.target.value > endDate) setEndDate(e.target.value);
                }}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Tanggal Selesai *
              </label>
              <input
                type="date"
                value={endDate}
                min={startDate}
                onChange={(e) => setEndDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Target Kuota LHP / Pegawai *
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={targetCount}
                onChange={(e) =>
                  setTargetCount(Math.max(1, Math.min(31, Number(e.target.value) || 1)))
                }
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Bisa 1, 2, 3 LHP atau lebih dalam rentang ini.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Ulangi untuk Berapa Bulan?
              </label>
              <select
                value={repeatMonths}
                onChange={(e) => setRepeatMonths(Number(e.target.value))}
                className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
              >
                <option value={1}>Hanya bulan ini (1x)</option>
                <option value={2}>2 bulan berturut-turut</option>
                <option value={3}>3 bulan (Triwulan)</option>
                <option value={6}>6 bulan (Semester)</option>
                <option value={12}>12 bulan (Setahun)</option>
              </select>
              <p className="text-[11px] text-slate-500 mt-1">
                Cocok untuk kegiatan rutin bulanan seperti KSA.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Target Anggota Tim
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setApplyToAllMembers(true)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  applyToAllMembers
                    ? "bg-violet-50 border-violet-500 text-violet-800"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Semua Anggota Tim ({currentMembers.length})
              </button>
              <button
                type="button"
                onClick={() => setApplyToAllMembers(false)}
                className={`px-3 py-2 rounded-xl border text-xs font-bold transition cursor-pointer ${
                  !applyToAllMembers
                    ? "bg-violet-50 border-violet-500 text-violet-800"
                    : "bg-white border-slate-200 text-slate-600 hover:bg-slate-50"
                }`}
              >
                Pilih Anggota Tertentu
              </button>
            </div>

            {!applyToAllMembers && (
              <div className="mt-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 max-h-40 overflow-y-auto space-y-1">
                {currentMembers.length === 0 ? (
                  <p className="text-xs text-slate-500 py-2 text-center">
                    Belum ada anggota terdaftar pada tim ini.
                  </p>
                ) : (
                  currentMembers.map((m) => {
                    const checked = selectedUserIds.includes(m.userId);
                    return (
                      <button
                        key={m.userId}
                        type="button"
                        onClick={() => toggleUser(m.userId)}
                        className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                          checked
                            ? "bg-violet-100/80 text-violet-950 font-semibold"
                            : "bg-white text-slate-700 hover:bg-slate-100"
                        }`}
                      >
                        <span className="flex items-center gap-2 truncate">
                          <Users className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                          <span className="truncate">{m.name}</span>
                        </span>
                        {checked && (
                          <Check className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                        )}
                      </button>
                    );
                  })
                )}
              </div>
            )}
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">
              Catatan Tambahan (Opsional)
            </label>
            <input
              type="text"
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Boleh dikosongkan (mis. pilih hari selain rapat kantor)"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:ring-2 focus:ring-violet-600 focus:outline-none"
            />
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs font-bold shadow-xs cursor-pointer"
            >
              {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
              Simpan Alokasi
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
