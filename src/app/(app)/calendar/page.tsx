"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Bookmark,
  CalendarDays,
  CalendarPlus,
  CalendarRange,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Clock,
  Edit3,
  Eye,
  FilePlus2,
  FileSpreadsheet,
  Loader2,
  MapPin,
  Plus,
  Trash2,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { DownloadButton } from "@/components/DownloadButton";
import { useCurrentUser } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";
import {
  CalendarAllocationModal,
  type ManageableTeamOption,
  type TeamMemberBrief,
} from "@/components/CalendarAllocationModal";
import { CalendarPlanImportModal } from "@/components/CalendarPlanImportModal";

interface CalendarLhp {
  id: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
}

interface CalendarPlanItem {
  id: string;
  planDate: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  note: string | null;
  allocationId: string | null;
  assignedByName: string | null;
  isAssignedByLeader: boolean;
}

interface PersonalAllocationItem {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  title: string;
  startDate: string;
  endDate: string;
  targetCount: number;
  note: string | null;
  completedCount: number;
  plannedCount: number;
  remainingCount: number;
  completedDates: string[];
  plannedDates: string[];
}

interface TeamCalendarLhp extends CalendarLhp {
  userId: string;
  userName: string;
  username: string;
  teamFormType?: string;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
  photoCount: number;
}

interface TeamCalendarPlan {
  id: string;
  userId: string;
  userName: string;
  username: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  planDate: string;
  note: string | null;
  allocationId: string | null;
  isAssignedByLeader: boolean;
  canManage: boolean;
}

interface TeamAllocationProgressMember {
  userId: string;
  name: string;
  completedCount: number;
  plannedCount: number;
  remainingCount: number;
  completedDates: string[];
  plannedDates: string[];
}

interface TeamAllocationItem {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  title: string;
  startDate: string;
  endDate: string;
  targetCount: number;
  note: string | null;
  applyToAllMembers: boolean;
  canManage: boolean;
  totalMembers: number;
  completedMembers: number;
  scheduledMembers: number;
  pendingMembers: number;
  members: TeamAllocationProgressMember[];
}

interface SimpleTeamOption {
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

function formatShortDateRange(start: string, end: string): string {
  const [, sm, sd] = start.split("-").map(Number);
  const [, em, ed] = end.split("-").map(Number);
  const sMonth = MONTH_NAMES[(sm || 1) - 1]?.slice(0, 3) || "";
  const eMonth = MONTH_NAMES[(em || 1) - 1]?.slice(0, 3) || "";
  if (start === end) return `${sd} ${sMonth}`;
  if (sm === em) return `${sd}–${ed} ${sMonth}`;
  return `${sd} ${sMonth} – ${ed} ${eMonth}`;
}

export default function CalendarPage() {
  const currentUser = useCurrentUser();
  const toast = useToast();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-12
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  // Tab: Kalender Saya vs Kalender Tim (khusus Admin, Pimpinan, Ketua Tim)
  const canMonitor = Boolean(currentUser?.canMonitor);
  const [mode, setMode] = useState<"personal" | "team">("personal");

  // Data Kalender Saya
  const [lhps, setLhps] = useState<CalendarLhp[]>([]);
  const [plans, setPlans] = useState<CalendarPlanItem[]>([]);
  const [allocations, setAllocations] = useState<PersonalAllocationItem[]>([]);
  const [availableTeams, setAvailableTeams] = useState<SimpleTeamOption[]>([]);
  const [blocks, setBlocks] = useState<CalendarBlock[]>([]);
  const [loadingPersonal, setLoadingPersonal] = useState(true);

  // Mode pilih tanggal cepat dari Kartu Alokasi (Kalender Saya)
  const [pickingAllocation, setPickingAllocation] =
    useState<PersonalAllocationItem | null>(null);

  // State form penanda tanggal pribadi (di dalam Bottom Sheet)
  const [planTeamId, setPlanTeamId] = useState("");
  const [planNote, setPlanNote] = useState("");
  const [savingPlan, setSavingPlan] = useState(false);
  const [editingPlanMode, setEditingPlanMode] = useState(false);
  const [editPlanDate, setEditPlanDate] = useState("");
  const [editPlanTeamId, setEditPlanTeamId] = useState("");
  const [editPlanNote, setEditPlanNote] = useState("");

  // Data Kalender Tim
  const [teamOptions, setTeamOptions] = useState<ManageableTeamOption[]>([]);
  const [selectedTeamId, setSelectedTeamId] = useState("");
  const [teamLhps, setTeamLhps] = useState<TeamCalendarLhp[]>([]);
  const [teamPlans, setTeamPlans] = useState<TeamCalendarPlan[]>([]);
  const [teamAllocations, setTeamAllocations] = useState<TeamAllocationItem[]>(
    []
  );
  const [teamMembersByTeam, setTeamMembersByTeam] = useState<
    Record<string, TeamMemberBrief[]>
  >({});
  const [teamBlocks, setTeamBlocks] = useState<CalendarBlock[]>([]);
  const [loadingTeam, setLoadingTeam] = useState(false);

  // UI state Kalender Tim
  const [allocationModalOpen, setAllocationModalOpen] = useState(false);
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [expandedAllocId, setExpandedAllocId] = useState<string | null>(null);
  const [showAssignMemberForm, setShowAssignMemberForm] = useState(false);
  const [assignTeamId, setAssignTeamId] = useState("");
  const [assignUserIds, setAssignUserIds] = useState<string[]>([]);
  const [assignNote, setAssignNote] = useState("");
  const [assignSaving, setAssignSaving] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const monthKey = `${year}-${String(month).padStart(2, "0")}`;

  const fetchPersonalCalendar = useCallback(async () => {
    setLoadingPersonal(true);
    try {
      const res = await fetch(`/api/calendar?month=${monthKey}`);
      const data = await res.json();
      if (res.ok) {
        setLhps(data.lhps || []);
        setBlocks(data.blocks || []);
        setPlans(data.plans || []);
        setAllocations(data.allocations || []);
        setAvailableTeams(data.availableTeams || []);
      }
    } finally {
      setLoadingPersonal(false);
    }
  }, [monthKey]);

  const fetchTeamCalendar = useCallback(async () => {
    if (!canMonitor) return;
    setLoadingTeam(true);
    try {
      const params = new URLSearchParams({ month: monthKey });
      if (selectedTeamId) params.set("teamId", selectedTeamId);
      const res = await fetch(`/api/calendar/team?${params.toString()}`);
      const data = await res.json();
      if (res.ok) {
        setTeamOptions(data.teams || []);
        setTeamLhps(data.lhps || []);
        setTeamPlans(data.plans || []);
        setTeamAllocations(data.allocations || []);
        setTeamBlocks(data.blocks || []);
        setTeamMembersByTeam(data.teamMembersByTeam || {});
      }
    } finally {
      setLoadingTeam(false);
    }
  }, [monthKey, selectedTeamId, canMonitor]);

  useEffect(() => {
    if (mode === "personal") {
      fetchPersonalCalendar();
    }
  }, [mode, fetchPersonalCalendar]);

  useEffect(() => {
    if (mode === "team" && canMonitor) {
      fetchTeamCalendar();
    }
  }, [mode, canMonitor, fetchTeamCalendar]);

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
    setPickingAllocation(null);
  }

  function nextMonth() {
    if (month === 12) {
      setMonth(1);
      setYear((y) => y + 1);
    } else {
      setMonth((m) => m + 1);
    }
    setSelectedDate(null);
    setPickingAllocation(null);
  }

  function goToToday() {
    const t = new Date();
    setYear(t.getFullYear());
    setMonth(t.getMonth() + 1);
    setSelectedDate(null);
    setPickingAllocation(null);
  }

  const firstWeekday = new Date(year, month - 1, 1).getDay();
  const daysInMonth = new Date(year, month, 0).getDate();

  const lhpByDate = new Map<string, CalendarLhp>();
  for (const l of lhps) lhpByDate.set(l.taskDate, l);

  const planByDate = new Map<string, CalendarPlanItem>();
  for (const p of plans) planByDate.set(p.planDate, p);

  const teamLhpsByDate = new Map<string, TeamCalendarLhp[]>();
  for (const tl of teamLhps) {
    const arr = teamLhpsByDate.get(tl.taskDate) || [];
    arr.push(tl);
    teamLhpsByDate.set(tl.taskDate, arr);
  }

  const teamPlansByDate = new Map<string, TeamCalendarPlan[]>();
  for (const tp of teamPlans) {
    const arr = teamPlansByDate.get(tp.planDate) || [];
    arr.push(tp);
    teamPlansByDate.set(tp.planDate, arr);
  }

  const activeBlocks = mode === "personal" ? blocks : teamBlocks;
  function getBlocksForDate(dateStr: string) {
    return activeBlocks.filter(
      (b) => b.startDate <= dateStr && b.endDate >= dateStr
    );
  }

  function getPersonalAllocationsForDate(dateStr: string) {
    return allocations.filter(
      (a) => a.startDate <= dateStr && a.endDate >= dateStr
    );
  }

  const manageableTeams = teamOptions.filter((t) => t.canManage);
  const canManageAnyTeam = manageableTeams.length > 0;

  function openDateSheet(dateStr: string) {
    setSelectedDate(dateStr);
    setEditingPlanMode(false);
    setShowAssignMemberForm(false);

    if (mode === "personal") {
      const existingPlan = planByDate.get(dateStr);
      if (existingPlan) {
        setEditPlanDate(existingPlan.planDate);
        setEditPlanTeamId(existingPlan.teamId);
        setEditPlanNote(existingPlan.note || "");
      } else {
        // Prioritaskan alokasi yang sedang dipilih, atau alokasi yang masih butuh tanggal di tanggal ini
        const matchingAlloc =
          (pickingAllocation &&
          pickingAllocation.startDate <= dateStr &&
          pickingAllocation.endDate >= dateStr
            ? pickingAllocation
            : null) ||
          getPersonalAllocationsForDate(dateStr).find(
            (a) => a.remainingCount > 0
          ) ||
          null;
        setPlanTeamId(
          matchingAlloc?.teamId || availableTeams[0]?.id || ""
        );
        setPlanNote("");
      }
    } else {
      const defaultManageTeam =
        (selectedTeamId &&
          manageableTeams.find((t) => t.id === selectedTeamId)?.id) ||
        manageableTeams[0]?.id ||
        "";
      setAssignTeamId(defaultManageTeam);
      setAssignUserIds([]);
      setAssignNote("");
    }
  }

  async function handleSavePersonalPlan(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDate || !planTeamId) return;
    setSavingPlan(true);
    try {
      const matchedAlloc =
        pickingAllocation &&
        pickingAllocation.teamId === planTeamId &&
        pickingAllocation.startDate <= selectedDate &&
        pickingAllocation.endDate >= selectedDate
          ? pickingAllocation.id
          : getPersonalAllocationsForDate(selectedDate).find(
              (a) => a.teamId === planTeamId && a.remainingCount > 0
            )?.id || null;

      const res = await fetch("/api/calendar/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: planTeamId,
          planDate: selectedDate,
          note: planNote.trim() || null,
          allocationId: matchedAlloc,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal menandai tanggal");
        return;
      }
      toast.success("Tanggal berhasil ditandai sebagai rencana LHP");
      setPickingAllocation(null);
      setSelectedDate(null);
      await fetchPersonalCalendar();
    } catch {
      toast.error("Gangguan jaringan saat menandai tanggal");
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleUpdatePersonalPlan(planId: string, e: React.FormEvent) {
    e.preventDefault();
    setSavingPlan(true);
    try {
      const res = await fetch(`/api/calendar/plans/${planId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          planDate: editPlanDate,
          teamId: editPlanTeamId,
          note: editPlanNote.trim() || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal mengubah penanda tanggal");
        return;
      }
      toast.success("Penanda tanggal berhasil diperbarui");
      setEditingPlanMode(false);
      setSelectedDate(null);
      await fetchPersonalCalendar();
    } catch {
      toast.error("Gangguan jaringan saat memperbarui penanda");
    } finally {
      setSavingPlan(false);
    }
  }

  async function handleDeletePlan(planId: string, isTeamView = false) {
    setDeletingId(planId);
    try {
      const res = await fetch(`/api/calendar/plans/${planId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal menghapus penanda tanggal");
        return;
      }
      toast.success("Penanda tanggal berhasil dihapus");
      if (isTeamView) {
        await fetchTeamCalendar();
      } else {
        setSelectedDate(null);
        await fetchPersonalCalendar();
      }
    } catch {
      toast.error("Gangguan jaringan saat menghapus penanda");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleDeleteAllocation(allocId: string) {
    setDeletingId(allocId);
    try {
      const res = await fetch(`/api/calendar/allocations/${allocId}`, {
        method: "DELETE",
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal menghapus alokasi");
        return;
      }
      toast.success("Alokasi rentang kegiatan berhasil dihapus");
      await fetchTeamCalendar();
    } catch {
      toast.error("Gangguan jaringan saat menghapus alokasi");
    } finally {
      setDeletingId(null);
    }
  }

  async function handleAssignMembersOnDate(e: React.FormEvent) {
    e.preventDefault();
    if (!selectedDate || !assignTeamId) return;
    if (assignUserIds.length === 0) {
      toast.error("Pilih minimal 1 anggota tim untuk ditandai");
      return;
    }
    setAssignSaving(true);
    try {
      const res = await fetch("/api/calendar/plans", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          teamId: assignTeamId,
          planDate: selectedDate,
          note: assignNote.trim() || null,
          userIds: assignUserIds,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error || "Gagal menjadwalkan anggota");
        return;
      }

      const skippedCount =
        (data.skippedWithLhp?.length || 0) +
        (data.skippedWithOtherPlan?.length || 0);
      if (skippedCount > 0) {
        toast.info(
          `${data.savedCount} pegawai ditandai · ${skippedCount} dilewati karena sudah punya jadwal/LHP di tanggal ini`
        );
      } else {
        toast.success(`${data.savedCount} pegawai berhasil ditandai di tanggal ini`);
      }

      setShowAssignMemberForm(false);
      setAssignUserIds([]);
      setAssignNote("");
      await fetchTeamCalendar();
    } catch {
      toast.error("Gangguan jaringan saat menjadwalkan anggota");
    } finally {
      setAssignSaving(false);
    }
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
  const selectedPlan = selectedDate ? planByDate.get(selectedDate) : undefined;
  const selectedTeamLhps = selectedDate
    ? teamLhpsByDate.get(selectedDate) || []
    : [];
  const selectedTeamPlans = selectedDate
    ? teamPlansByDate.get(selectedDate) || []
    : [];
  const selectedBlocks = selectedDate ? getBlocksForDate(selectedDate) : [];
  const selectedTeamOnlyBlock = selectedBlocks.find(
    (b) => b.blockType === "TEAM_ONLY"
  );

  const uniqueEmployeesThisMonth = new Set([
    ...teamLhps.map((x) => x.userId),
    ...teamPlans.map((x) => x.userId),
  ]).size;
  const loading = mode === "personal" ? loadingPersonal : loadingTeam;
  const assignMembersList = teamMembersByTeam[assignTeamId] || [];

  return (
    <div className="space-y-5">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          {mode === "personal"
            ? "Kalender Perjalanan Dinas"
            : "Kalender Tim & Alokasi Jadwal"}
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          {mode === "personal"
            ? "Tandai tanggal rencana LHP terlebih dahulu atau langsung buat LHP. 1 hari maksimal 1 LHP."
            : "Pantau LHP, penanda rencana anggota, serta atur alokasi rentang jadwal kegiatan tim Anda."}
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
                setPickingAllocation(null);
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
                setPickingAllocation(null);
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
            <div className="flex flex-wrap items-center gap-2.5">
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
                {teamLhps.length} LHP · {teamPlans.length} Rencana ·{" "}
                {uniqueEmployeesThisMonth} Pegawai
              </span>

              {canManageAnyTeam && (
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setImportModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" />
                    Impor Excel
                  </button>
                  <button
                    type="button"
                    onClick={() => setAllocationModalOpen(true)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 text-white text-xs font-bold shadow-xs transition cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Buat Alokasi Rentang
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* KARTU ALOKASI TUGAS BULAN INI — MODE PERSONAL */}
      {mode === "personal" && allocations.length > 0 && (
        <div className="bg-white rounded-2xl border border-violet-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                <CalendarRange className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Alokasi Tugas Bulan Ini ({allocations.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Pilih tanggal kosong di kalender sesuai rentang kegiatan Anda.
                </p>
              </div>
            </div>
            {pickingAllocation && (
              <button
                type="button"
                onClick={() => setPickingAllocation(null)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-[11px] font-bold cursor-pointer"
              >
                <X className="w-3 h-3" /> Batal Pilih
              </button>
            )}
          </div>

          <div className="grid sm:grid-cols-2 gap-2.5">
            {allocations.map((a) => {
              const isFulfilled = a.completedCount >= a.targetCount;
              const isScheduled =
                !isFulfilled &&
                a.completedCount + a.plannedCount >= a.targetCount;
              const isPickingThis = pickingAllocation?.id === a.id;

              return (
                <div
                  key={a.id}
                  className={`rounded-xl border p-3 flex flex-col justify-between gap-2.5 transition ${
                    isPickingThis
                      ? "bg-violet-50 border-violet-500 ring-2 ring-violet-200"
                      : isFulfilled
                        ? "bg-emerald-50/50 border-emerald-200"
                        : isScheduled
                          ? "bg-violet-50/40 border-violet-200"
                          : "bg-slate-50/70 border-slate-200"
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                        style={{ backgroundColor: a.teamColor || "#0284c7" }}
                      >
                        {a.teamCode}
                      </span>
                      <span className="text-xs font-bold text-slate-900">
                        {a.title}
                      </span>
                    </div>
                    <div className="text-[11px] text-slate-600 flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      <span>
                        Rentang:{" "}
                        <strong className="text-slate-800">
                          {formatShortDateRange(a.startDate, a.endDate)}
                        </strong>
                      </span>
                      <span>·</span>
                      <span>
                        Target:{" "}
                        <strong className="text-slate-800">
                          {a.targetCount} LHP
                        </strong>
                      </span>
                    </div>
                    {a.note && (
                      <p className="text-[11px] text-slate-500">{a.note}</p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-slate-200/70">
                    {isFulfilled ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        Terpenuhi ({a.completedCount}/{a.targetCount} LHP)
                      </span>
                    ) : isScheduled ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-violet-700">
                        <Bookmark className="w-3.5 h-3.5" />
                        Terjadwal ({a.completedCount} LHP, {a.plannedCount}{" "}
                        rencana)
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-amber-700">
                        <Clock className="w-3.5 h-3.5" />
                        Sisa {a.remainingCount} tanggal belum dipilih
                      </span>
                    )}

                    {a.remainingCount > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setPickingAllocation(isPickingThis ? null : a)
                        }
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold transition cursor-pointer shrink-0 ${
                          isPickingThis
                            ? "bg-violet-700 text-white"
                            : "bg-violet-100 hover:bg-violet-200 text-violet-800"
                        }`}
                      >
                        {isPickingThis ? "Pilih di Kalender ↓" : "Pilih Tanggal"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* KARTU ALOKASI RENTANG BULAN INI — MODE KALENDER TIM */}
      {mode === "team" && teamAllocations.length > 0 && (
        <div className="bg-white rounded-2xl border border-violet-200 p-4 shadow-xs space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-7 h-7 rounded-lg bg-violet-100 text-violet-700 flex items-center justify-center">
                <CalendarRange className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900">
                  Alokasi Rentang Kegiatan Bulan Ini ({teamAllocations.length})
                </h2>
                <p className="text-[11px] text-slate-500">
                  Pantau siapa saja anggota yang sudah memilih tanggal atau
                  menyelesaikan LHP.
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            {teamAllocations.map((a) => {
              const isExpanded = expandedAllocId === a.id;
              return (
                <div
                  key={a.id}
                  className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2.5"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: a.teamColor || "#0284c7" }}
                        >
                          {a.teamCode}
                        </span>
                        <span className="text-sm font-bold text-slate-900">
                          {a.title}
                        </span>
                        <span className="text-xs text-slate-500">
                          ({formatShortDateRange(a.startDate, a.endDate)} ·{" "}
                          Target {a.targetCount} LHP/org)
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-[11px] font-semibold">
                        <span className="px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                          Selesai: {a.completedMembers}/{a.totalMembers}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800">
                          Terjadwal: {a.scheduledMembers}
                        </span>
                        <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800">
                          Belum Pilih: {a.pendingMembers}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 self-start sm:self-center">
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedAllocId(isExpanded ? null : a.id)
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
                      >
                        {isExpanded ? (
                          <>
                            Tutup <ChevronUp className="w-3.5 h-3.5" />
                          </>
                        ) : (
                          <>
                            Rincian ({a.totalMembers}){" "}
                            <ChevronDown className="w-3.5 h-3.5" />
                          </>
                        )}
                      </button>
                      {a.canManage && (
                        <button
                          type="button"
                          disabled={deletingId === a.id}
                          onClick={() => handleDeleteAllocation(a.id)}
                          aria-label="Hapus alokasi"
                          className="p-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer"
                        >
                          {deletingId === a.id ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Trash2 className="w-3.5 h-3.5" />
                          )}
                        </button>
                      )}
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="pt-2 border-t border-slate-200 grid sm:grid-cols-2 gap-1.5">
                      {a.members.length === 0 ? (
                        <p className="text-xs text-slate-500 col-span-2">
                          Belum ada anggota terdaftar pada tim ini.
                        </p>
                      ) : (
                        a.members.map((m) => {
                          const done = m.completedCount >= a.targetCount;
                          const planned =
                            !done &&
                            m.completedCount + m.plannedCount >= a.targetCount;
                          return (
                            <div
                              key={m.userId}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white border border-slate-200/80 text-xs"
                            >
                              <span className="font-medium text-slate-800 truncate">
                                {m.name}
                              </span>
                              {done ? (
                                <span className="text-[11px] font-bold text-emerald-700 shrink-0">
                                  LHP ({m.completedCount}/{a.targetCount})
                                </span>
                              ) : planned ? (
                                <span className="text-[11px] font-bold text-violet-700 shrink-0">
                                  Tgl{" "}
                                  {m.plannedDates
                                    .map((d) => Number(d.split("-")[2]))
                                    .join(", ")}
                                </span>
                              ) : (
                                <span className="text-[11px] font-bold text-amber-700 shrink-0">
                                  Belum pilih
                                </span>
                              )}
                            </div>
                          );
                        })
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Banner bantuan saat mode Pilih Tanggal dari Alokasi aktif */}
      {mode === "personal" && pickingAllocation && (
        <div className="rounded-xl bg-violet-700 text-white px-4 py-3 text-xs sm:text-sm font-semibold flex flex-wrap items-center justify-between gap-2 shadow-sm">
          <span>
            Ketuk salah satu tanggal yang disorot ungu (
            {formatShortDateRange(
              pickingAllocation.startDate,
              pickingAllocation.endDate
            )}
            ) untuk menandai rencana <strong>{pickingAllocation.teamCode}</strong>
            .
          </span>
          <button
            type="button"
            onClick={() => setPickingAllocation(null)}
            className="px-2.5 py-1 rounded-lg bg-white/20 hover:bg-white/30 text-xs font-bold cursor-pointer"
          >
            Selesai
          </button>
        </div>
      )}

      {/* Legend */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-medium text-slate-600 bg-white px-4 py-3 rounded-2xl border border-slate-200">
        {mode === "personal" ? (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-600" />
              Sudah ada LHP (terkunci 1/hari)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-violet-100 border border-dashed border-violet-500" />
              Rencana / Tanda Jadwal
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-400" />
              Pengingat Agenda Admin
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-white border border-slate-300" />
              Kosong
            </span>
          </>
        ) : (
          <>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-sky-600" />
              LHP Tercatat
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-violet-100 border border-dashed border-violet-500" />
              Tanda Rencana (Belum LHP)
            </span>
            <span className="flex items-center gap-1.5">
              <span className="w-3 h-3 rounded-sm bg-amber-400" />
              Agenda Admin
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
                const plan = planByDate.get(cell.dateStr);
                const inPickingWindow = Boolean(
                  pickingAllocation &&
                    pickingAllocation.startDate <= cell.dateStr &&
                    pickingAllocation.endDate >= cell.dateStr &&
                    !lhp
                );

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => openDateSheet(cell.dateStr!)}
                    className={`min-h-[84px] sm:min-h-[112px] p-1.5 sm:p-2 text-left border-b border-r border-slate-100 flex flex-col justify-between transition cursor-pointer ${
                      isSelected
                        ? "ring-2 ring-inset ring-sky-600 bg-sky-50/40"
                        : inPickingWindow
                          ? "ring-2 ring-inset ring-violet-400 bg-violet-50/80 hover:bg-violet-100/70"
                          : lhp
                            ? "bg-sky-50/60 hover:bg-sky-50"
                            : plan
                              ? "bg-violet-50/60 hover:bg-violet-50"
                              : hasWarning
                                ? "bg-amber-50/70 hover:bg-amber-50"
                                : "hover:bg-slate-50"
                    }`}
                  >
                    <span
                      className={`text-xs sm:text-sm font-bold ${
                        lhp
                          ? "text-sky-800"
                          : plan || inPickingWindow
                            ? "text-violet-800"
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
                      {!lhp && plan && (
                        <div
                          className="text-[10px] font-bold bg-violet-100 text-violet-800 border border-dashed border-violet-400 px-1.5 py-0.5 rounded flex items-center gap-0.5 truncate"
                          title={`Rencana ${plan.teamCode}${plan.note ? ` - ${plan.note}` : ""}`}
                        >
                          <Bookmark className="w-2.5 h-2.5 shrink-0" />
                          <span className="truncate">{plan.teamCode}</span>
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
              const dayTeamPlans = teamPlansByDate.get(cell.dateStr) || [];
              const hasTeamLhps = dayTeamLhps.length > 0;
              const hasTeamPlans = dayTeamPlans.length > 0;

              return (
                <button
                  key={cell.dateStr}
                  type="button"
                  onClick={() => openDateSheet(cell.dateStr!)}
                  className={`min-h-[84px] sm:min-h-[112px] p-1.5 sm:p-2 text-left border-b border-r border-slate-100 flex flex-col justify-between transition cursor-pointer ${
                    isSelected
                      ? "ring-2 ring-inset ring-sky-600 bg-sky-50/60"
                      : hasTeamLhps
                        ? "bg-sky-50/50 hover:bg-sky-50"
                        : hasTeamPlans
                          ? "bg-violet-50/50 hover:bg-violet-50"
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
                          : hasTeamPlans
                            ? "text-violet-800"
                            : hasWarning
                              ? "text-amber-800"
                              : "text-slate-700"
                      }`}
                    >
                      {cell.day}
                    </span>
                    <div className="flex items-center gap-0.5">
                      {hasTeamLhps && (
                        <span className="px-1.5 py-0.5 rounded-full bg-sky-700 text-white text-[9px] sm:text-[10px] font-bold">
                          {dayTeamLhps.length}
                        </span>
                      )}
                      {hasTeamPlans && (
                        <span
                          className="px-1.5 py-0.5 rounded-full bg-violet-100 border border-dashed border-violet-400 text-violet-800 text-[9px] sm:text-[10px] font-bold"
                          title={`${dayTeamPlans.length} tanda rencana`}
                        >
                          {dayTeamPlans.length}
                        </span>
                      )}
                    </div>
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
                        +{dayTeamLhps.length - 2} LHP
                      </div>
                    )}
                    {hasTeamPlans && (
                      <div className="text-[9px] sm:text-[10px] font-bold bg-violet-100 text-violet-800 border border-dashed border-violet-400 px-1 py-0.5 rounded flex items-center gap-0.5 truncate">
                        <Bookmark className="w-2.5 h-2.5 shrink-0" />
                        <span className="truncate">
                          {dayTeamPlans.length === 1
                            ? dayTeamPlans[0].userName.split(" ")[0]
                            : `${dayTeamPlans.length} rencana`}
                        </span>
                      </div>
                    )}
                    {hasTeamLhps && (
                      <div className="sm:hidden text-[9px] font-bold text-sky-800 truncate">
                        {dayTeamLhps.length} LHP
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

      {/* Modal Buat Alokasi Rentang (Khusus Admin / Ketua Tim) */}
      <CalendarAllocationModal
        open={allocationModalOpen}
        onClose={() => setAllocationModalOpen(false)}
        onCreated={fetchTeamCalendar}
        teams={teamOptions}
        teamMembersByTeam={teamMembersByTeam}
        defaultTeamId={selectedTeamId || undefined}
        defaultYear={year}
        defaultMonth={month}
      />

      {/* Modal Impor Jadwal Massal Excel (Khusus Admin / Ketua Tim) */}
      <CalendarPlanImportModal
        open={importModalOpen}
        onClose={() => setImportModalOpen(false)}
        onImported={fetchTeamCalendar}
        teams={teamOptions}
        defaultTeamId={selectedTeamId || undefined}
        defaultMonth={monthKey}
      />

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
            className="w-full sm:max-w-lg rounded-t-3xl sm:rounded-2xl bg-white shadow-2xl border border-slate-200/80 overflow-hidden flex flex-col max-h-[86vh] sipandu-sheet-in"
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
                    : `Kalender Tim · ${selectedTeamLhps.length} LHP · ${selectedTeamPlans.length} Rencana`}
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
              {/* ==================== MODE KALENDER SAYA ==================== */}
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
                  ) : selectedPlan ? (
                    <div className="rounded-2xl bg-violet-50/80 border border-dashed border-violet-300 p-4 space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                            style={{
                              backgroundColor:
                                selectedPlan.teamColor || "#6d28d9",
                            }}
                          >
                            {selectedPlan.teamCode}
                          </span>
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-violet-100 text-violet-800">
                            <Bookmark className="w-3 h-3" /> Rencana LHP
                          </span>
                        </div>
                        {selectedPlan.isAssignedByLeader && (
                          <span className="text-[11px] font-semibold text-violet-700">
                            Dijadwalkan: {selectedPlan.assignedByName || "Ketua Tim"}
                          </span>
                        )}
                      </div>

                      <div>
                        <div className="text-sm font-bold text-slate-900">
                          {selectedPlan.teamName}
                        </div>
                        {selectedPlan.note && (
                          <p className="text-xs text-slate-600 mt-1">
                            Catatan: {selectedPlan.note}
                          </p>
                        )}
                      </div>

                      {!editingPlanMode ? (
                        <>
                          <Link
                            href={`/lhp/new?date=${selectedDate}&teamId=${selectedPlan.teamId}${selectedPlan.note ? `&destination=${encodeURIComponent(selectedPlan.note)}` : ""}`}
                            className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold shadow-sm transition"
                          >
                            <FilePlus2 className="w-4 h-4" />
                            Lanjutkan Jadi LHP
                          </Link>

                          <div className="flex items-center gap-2 pt-0.5">
                            <button
                              type="button"
                              onClick={() => setEditingPlanMode(true)}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-white border border-violet-200 hover:bg-violet-100/60 text-xs font-bold text-violet-800 cursor-pointer transition"
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                              Geser / Ubah
                            </button>
                            <button
                              type="button"
                              disabled={deletingId === selectedPlan.id}
                              onClick={() => handleDeletePlan(selectedPlan.id)}
                              className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-red-200 hover:bg-red-50 text-xs font-bold text-red-700 disabled:opacity-50 cursor-pointer transition"
                            >
                              {deletingId === selectedPlan.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                              Hapus Tanda
                            </button>
                          </div>
                        </>
                      ) : (
                        <form
                          onSubmit={(e) =>
                            handleUpdatePersonalPlan(selectedPlan.id, e)
                          }
                          className="space-y-3 pt-2 border-t border-violet-200"
                        >
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Pindah ke Tanggal
                            </label>
                            <input
                              type="date"
                              value={editPlanDate}
                              onChange={(e) => setEditPlanDate(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                            />
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Kegiatan
                            </label>
                            <select
                              value={editPlanTeamId}
                              onChange={(e) => setEditPlanTeamId(e.target.value)}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                            >
                              {availableTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  [{t.code}] {t.name}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div>
                            <label className="block text-xs font-bold text-slate-700 mb-1">
                              Catatan / Rencana Lokasi (Opsional)
                            </label>
                            <input
                              type="text"
                              value={editPlanNote}
                              onChange={(e) => setEditPlanNote(e.target.value)}
                              placeholder="Contoh: Desa Cintakarya, Kecamatan Samarang"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                            />
                          </div>
                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingPlanMode(false)}
                              className="px-3 py-2 rounded-xl border border-slate-300 bg-white text-xs font-semibold text-slate-700 cursor-pointer"
                            >
                              Batal
                            </button>
                            <button
                              type="submit"
                              disabled={savingPlan}
                              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                            >
                              {savingPlan && (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              )}
                              Simpan Perubahan
                            </button>
                          </div>
                        </form>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-3">
                      {/* Form Cepat Tandai Tanggal Tanpa Bikin LHP */}
                      <form
                        onSubmit={handleSavePersonalPlan}
                        className="rounded-2xl bg-violet-50/60 border border-violet-200 p-4 space-y-3"
                      >
                        <div className="flex items-center gap-2">
                          <CalendarPlus className="w-4 h-4 text-violet-700" />
                          <div className="text-xs font-bold text-violet-950">
                            Tandai Tanggal Dulu (Belum Perlu Buat LHP)
                          </div>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Pilih Kegiatan *
                          </label>
                          <select
                            value={planTeamId}
                            onChange={(e) => setPlanTeamId(e.target.value)}
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-medium focus:ring-2 focus:ring-violet-600 focus:outline-none"
                          >
                            {availableTeams.map((t) => (
                              <option key={t.id} value={t.id}>
                                [{t.code}] {t.name}
                              </option>
                            ))}
                          </select>
                        </div>

                        <div>
                          <label className="block text-[11px] font-bold text-slate-700 mb-1">
                            Catatan / Rencana Lokasi (boleh dikosongkan)
                          </label>
                          <input
                            type="text"
                            value={planNote}
                            onChange={(e) => setPlanNote(e.target.value)}
                            placeholder="Contoh: Desa Cintakarya, Kecamatan Samarang"
                            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                          />
                        </div>

                        <button
                          type="submit"
                          disabled={savingPlan || !planTeamId}
                          className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2.5 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs sm:text-sm font-bold shadow-xs cursor-pointer transition"
                        >
                          {savingPlan ? (
                            <Loader2 className="w-4 h-4 animate-spin" />
                          ) : (
                            <Bookmark className="w-4 h-4" />
                          )}
                          Tandai Tanggal Ini
                        </button>
                      </form>

                      {/* Atau Langsung Buat LHP */}
                      <div className="rounded-2xl bg-slate-50 border border-slate-200/90 p-3.5 text-center space-y-2">
                        <p className="text-[11px] text-slate-500">
                          Sudah turun lapangan? Bisa langsung buat LHP sekarang:
                        </p>
                        <Link
                          href={`/lhp/new?date=${selectedDate}${planTeamId ? `&teamId=${planTeamId}` : selectedTeamOnlyBlock?.teamId ? `&teamId=${selectedTeamOnlyBlock.teamId}` : ""}`}
                          className="w-full inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold shadow-sm transition"
                        >
                          <FilePlus2 className="w-4 h-4" />
                          Buat LHP Tanggal Ini
                        </Link>
                      </div>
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

              {/* ==================== MODE KALENDER TIM ==================== */}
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

                  {/* Tombol & Form Tetapkan Tanggal untuk Anggota (Admin / Ketua Tim) */}
                  {canManageAnyTeam && (
                    <div className="rounded-xl border border-violet-200 bg-violet-50/50 p-3.5 space-y-3">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold text-violet-950 flex items-center gap-1.5">
                          <UserPlus className="w-4 h-4 text-violet-700" />
                          Alokasikan Tanggal Ini ke Anggota
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setShowAssignMemberForm((prev) => !prev)
                          }
                          className="px-2.5 py-1 rounded-lg bg-violet-700 hover:bg-violet-800 text-white text-[11px] font-bold cursor-pointer"
                        >
                          {showAssignMemberForm ? "Tutup" : "+ Tandai Anggota"}
                        </button>
                      </div>

                      {showAssignMemberForm && (
                        <form
                          onSubmit={handleAssignMembersOnDate}
                          className="space-y-2.5 pt-2 border-t border-violet-200"
                        >
                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Tim / Kegiatan
                            </label>
                            <select
                              value={assignTeamId}
                              onChange={(e) => {
                                setAssignTeamId(e.target.value);
                                setAssignUserIds([]);
                              }}
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                            >
                              {manageableTeams.map((t) => (
                                <option key={t.id} value={t.id}>
                                  [{t.code}] {t.name}
                                </option>
                              ))}
                            </select>
                          </div>

                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label className="text-[11px] font-bold text-slate-700">
                                Pilih Pegawai ({assignUserIds.length} dipilih)
                              </label>
                              {assignMembersList.length > 0 && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setAssignUserIds(
                                      assignUserIds.length ===
                                        assignMembersList.length
                                        ? []
                                        : assignMembersList.map((m) => m.userId)
                                    )
                                  }
                                  className="text-[11px] font-bold text-violet-700 hover:underline cursor-pointer"
                                >
                                  {assignUserIds.length ===
                                  assignMembersList.length
                                    ? "Kosongkan"
                                    : "Pilih Semua"}
                                </button>
                              )}
                            </div>
                            <div className="rounded-xl border border-slate-200 bg-white p-2 max-h-36 overflow-y-auto space-y-1">
                              {assignMembersList.length === 0 ? (
                                <p className="text-xs text-slate-400 text-center py-2">
                                  Belum ada anggota pada tim ini.
                                </p>
                              ) : (
                                assignMembersList.map((m) => {
                                  const checked = assignUserIds.includes(
                                    m.userId
                                  );
                                  return (
                                    <button
                                      key={m.userId}
                                      type="button"
                                      onClick={() =>
                                        setAssignUserIds((prev) =>
                                          prev.includes(m.userId)
                                            ? prev.filter((x) => x !== m.userId)
                                            : [...prev, m.userId]
                                        )
                                      }
                                      className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs cursor-pointer transition ${
                                        checked
                                          ? "bg-violet-100 text-violet-950 font-semibold"
                                          : "hover:bg-slate-50 text-slate-700"
                                      }`}
                                    >
                                      <span className="truncate">{m.name}</span>
                                      {checked && (
                                        <Check className="w-3.5 h-3.5 text-violet-700 shrink-0" />
                                      )}
                                    </button>
                                  );
                                })
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-bold text-slate-700 mb-1">
                              Catatan / Lokasi (boleh dikosongkan)
                            </label>
                            <input
                              type="text"
                              value={assignNote}
                              onChange={(e) => setAssignNote(e.target.value)}
                              placeholder="Contoh: Desa Cintakarya, Kecamatan Samarang"
                              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
                            />
                          </div>

                          <button
                            type="submit"
                            disabled={assignSaving || assignUserIds.length === 0}
                            className="w-full inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-700 hover:bg-violet-800 disabled:opacity-50 text-white text-xs font-bold cursor-pointer"
                          >
                            {assignSaving && (
                              <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            )}
                            Simpan Penanda ({assignUserIds.length} Pegawai)
                          </button>
                        </form>
                      )}
                    </div>
                  )}

                  {/* Daftar Penanda Rencana Tim pada Tanggal Ini */}
                  {selectedTeamPlans.length > 0 && (
                    <div className="space-y-2">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-violet-700">
                        Tanda Rencana ({selectedTeamPlans.length})
                      </div>
                      {selectedTeamPlans.map((p) => (
                        <div
                          key={p.id}
                          className="rounded-xl border border-dashed border-violet-300 bg-violet-50/50 p-3 flex items-start justify-between gap-2"
                        >
                          <div className="space-y-0.5 min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-bold text-slate-900 text-sm">
                                {p.userName}
                              </span>
                              <span
                                className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                                style={{
                                  backgroundColor: p.teamColor || "#6d28d9",
                                }}
                              >
                                {p.teamCode}
                              </span>
                              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-violet-100 text-violet-800">
                                {p.isAssignedByLeader
                                  ? "Alokasi Tim"
                                  : "Rencana Pegawai"}
                              </span>
                            </div>
                            {p.note && (
                              <div className="text-xs text-slate-600">
                                Catatan: {p.note}
                              </div>
                            )}
                          </div>
                          {p.canManage && (
                            <button
                              type="button"
                              disabled={deletingId === p.id}
                              onClick={() => handleDeletePlan(p.id, true)}
                              aria-label="Hapus penanda"
                              className="p-1.5 rounded-lg bg-white border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50 cursor-pointer shrink-0"
                            >
                              {deletingId === p.id ? (
                                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Daftar LHP Tim pada Tanggal Ini */}
                  {selectedTeamLhps.length > 0 && (
                    <div className="space-y-2.5">
                      <div className="text-[11px] font-bold uppercase tracking-wider text-sky-700">
                        LHP Tercatat ({selectedTeamLhps.length})
                      </div>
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

                  {selectedTeamLhps.length === 0 &&
                    selectedTeamPlans.length === 0 && (
                      <div className="py-6 text-center space-y-1">
                        <p className="text-sm font-medium text-slate-600">
                          Belum ada LHP maupun tanda rencana pada tanggal ini
                        </p>
                        <p className="text-xs text-slate-400">
                          Anda dapat langsung menandai anggota di atas untuk
                          menjadwalkan kegiatan pada tanggal ini.
                        </p>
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
