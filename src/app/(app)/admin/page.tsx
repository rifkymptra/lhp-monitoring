"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  Briefcase,
  Building2,
  Check,
  Crown,
  Download,
  ExternalLink,
  KeyRound,
  Loader2,
  Plus,
  Save,
  Search,
  Sparkles,
  Trash2,
  Upload,
  UserCheck,
  UserPlus,
  Users,
  X,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { downloadFileSafely } from "@/lib/download-client";
import type { CustomFormSchema } from "@/lib/custom-form";

interface AdminUser {
  id: string;
  username: string;
  name: string;
  nip: string | null;
  jabatan: string | null;
  role: "ADMIN" | "PIMPINAN" | "PEGAWAI";
  isActive: boolean;
  teams: Array<{
    teamId: string;
    teamCode: string;
    teamName: string;
    teamRole: "LEADER" | "MEMBER";
  }>;
}

interface AdminTeam {
  id: string;
  code: string;
  name: string;
  defaultPerihal: string;
  description: string | null;
  color: string;
  formType?: string;
  formTemplateId?: string | null;
  formTemplateName?: string | null;
  formSchema?: CustomFormSchema | null;
  isActive: boolean;
  members: Array<{
    userId: string;
    userName: string;
    username: string;
    teamRole: "LEADER" | "MEMBER";
  }>;
}

interface AdminBlock {
  id: string;
  title: string;
  reason: string | null;
  startDate: string;
  endDate: string;
  scope: "GLOBAL" | "TEAM" | "USER";
  blockType: "FULL_BLOCK" | "TEAM_ONLY";
  teamName: string | null;
  teamCode: string | null;
  targetUserName: string | null;
  targetUsers?: Array<{ id: string; name: string; username: string }>;
}

interface FormTemplateOption {
  id: string;
  name: string;
  description: string | null;
  schema: CustomFormSchema;
}

export default function AdminPage() {
  const toast = useToast();
  const [tab, setTab] = useState<"users" | "teams" | "blocks" | "settings">(
    "users"
  );
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [formTemplates, setFormTemplates] = useState<FormTemplateOption[]>([]);
  const [blocks, setBlocks] = useState<AdminBlock[]>([]);
  const [officeHead, setOfficeHead] = useState({
    headOfficeTitle: "Kepala BPS Kabupaten Garut",
    headOfficeName: "Sidik Edi Sutopo, S.Si., M.Stat.",
    headOfficeNip: "19770526 199912 1 001",
  });
  const [savingSettings, setSavingSettings] = useState(false);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // --- Form tambah pegawai ---
  const [newUser, setNewUser] = useState({
    username: "",
    password: "",
    name: "",
    nip: "",
    jabatan: "",
    role: "PEGAWAI" as "ADMIN" | "PIMPINAN" | "PEGAWAI",
  });
  const [selectedUserTeams, setSelectedUserTeams] = useState<
    Record<string, "NONE" | "MEMBER" | "LEADER">
  >({});
  const [submittingUser, setSubmittingUser] = useState(false);
  const submittingUserRef = useRef(false);

  // --- Import Excel ---
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    total: number;
    created: number;
    skipped: number;
    errors: Array<{ row: number; username: string; message: string }>;
  } | null>(null);

  // --- Form tambah tim ---
  const [newTeam, setNewTeam] = useState({
    code: "",
    name: "",
    defaultPerihal: "",
    color: "#0284c7",
    formSelection: "STANDARD", // "STANDARD" | "SPKRT_2027" | "TPL:<uuid>"
  });
  const [submittingTeam, setSubmittingTeam] = useState(false);
  const submittingTeamRef = useRef(false);

  // --- Efficient Team Member Editor (untuk 40+ pegawai) ---
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamMemberDraft, setTeamMemberDraft] = useState<
    Record<string, "NONE" | "MEMBER" | "LEADER">
  >({});
  const [memberSearch, setMemberSearch] = useState("");
  const [memberFilter, setMemberFilter] = useState<
    "ALL" | "SELECTED" | "LEADER" | "UNSELECTED"
  >("ALL");
  const [savingMembers, setSavingMembers] = useState(false);

  // --- Form penandaan kalender (warning) + multi-select pegawai + anti double submit ---
  const [newBlock, setNewBlock] = useState({
    title: "",
    reason: "",
    startDate: "",
    endDate: "",
    scope: "GLOBAL" as "GLOBAL" | "TEAM" | "USER",
    blockType: "FULL_BLOCK" as "FULL_BLOCK" | "TEAM_ONLY",
    teamId: "",
  });
  const [selectedBlockUserIds, setSelectedBlockUserIds] = useState<string[]>(
    []
  );
  const [blockUserSearch, setBlockUserSearch] = useState("");
  const [submittingBlock, setSubmittingBlock] = useState(false);
  const submittingBlockRef = useRef(false);

  // Reusable confirm dialog state
  const [confirmState, setConfirmState] = useState<{
    open: boolean;
    title: string;
    description: string;
    confirmLabel: string;
    variant: "danger" | "warning" | "primary";
    onConfirm: () => Promise<void> | void;
  } | null>(null);
  const [confirmLoading, setConfirmLoading] = useState(false);

  async function runConfirmedAction() {
    if (!confirmState) return;
    setConfirmLoading(true);
    try {
      await confirmState.onConfirm();
    } finally {
      setConfirmLoading(false);
      setConfirmState(null);
    }
  }

  async function refreshAll(signal?: AbortSignal) {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/bootstrap", { signal });
      if (!res.ok) {
        const d = await res.json().catch(() => ({}));
        setError(d.error || "Gagal memuat data Panel Admin");
        return;
      }
      const data = await res.json();
      setUsers(data.users || []);
      setTeams(data.teams || []);
      setBlocks(data.blocks || []);
      if (data.settings) setOfficeHead(data.settings);
      setFormTemplates(data.templates || []);
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") return;
      setError("Koneksi terputus saat memuat Panel Admin. Coba muat ulang.");
    } finally {
      if (!signal?.aborted) {
        setLoading(false);
      }
    }
  }

  useEffect(() => {
    const controller = new AbortController();
    refreshAll(controller.signal);
    return () => controller.abort();
  }, []);

  function flash(msg: string) {
    setError("");
    setNotice(msg);
    toast.success(msg);
    setTimeout(() => setNotice(""), 4000);
  }

  // --- USERS ---
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    if (submittingUserRef.current) return;
    submittingUserRef.current = true;
    setSubmittingUser(true);
    setError("");

    try {
      const teamAssignments = Object.entries(selectedUserTeams)
        .filter(([, role]) => role !== "NONE")
        .map(([teamId, teamRole]) => ({
          teamId,
          teamRole: teamRole as "LEADER" | "MEMBER",
        }));

      const res = await fetch("/api/admin/users", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newUser, teamAssignments }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menambah pegawai");
        return;
      }
      setNewUser({
        username: "",
        password: "",
        name: "",
        nip: "",
        jabatan: "",
        role: "PEGAWAI",
      });
      setSelectedUserTeams({});
      flash(`Pegawai ${data.user.name} berhasil ditambahkan.`);
      refreshAll();
    } finally {
      submittingUserRef.current = false;
      setSubmittingUser(false);
    }
  }

  async function handleResetPassword(u: AdminUser) {
    const pw = prompt(
      `Masukkan password baru untuk ${u.name} (@${u.username}):`
    );
    if (!pw || pw.length < 5) {
      if (pw !== null) {
        toast.error("Password terlalu pendek", "Password minimal 5 karakter.");
      }
      return;
    }
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword: pw }),
    });
    if (res.ok) flash(`Password @${u.username} berhasil direset.`);
  }

  function requestDeleteUser(u: AdminUser) {
    setConfirmState({
      open: true,
      title: `Hapus Akun ${u.name}?`,
      description: `Akun @${u.username} beserta seluruh data LHP milik pegawai ini akan dihapus permanen. Yakin ingin menghapus?`,
      confirmLabel: "Ya, Hapus Akun",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/users/${u.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          flash(`Akun @${u.username} dihapus.`);
          refreshAll();
        } else {
          const d = await res.json();
          setError(d.error || "Gagal menghapus akun");
        }
      },
    });
  }

  async function handleImportFile(file: File) {
    setImporting(true);
    setError("");
    setImportResult(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/users/import", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal import file";
        setError(msg);
        toast.error("Import Excel gagal", msg);
      } else {
        setImportResult(data);
        toast.success(
          `Import Excel selesai (${data.created} akun dibuat)`,
          `${data.skipped} dilewati · ${data.errors?.length ?? 0} gagal dari ${data.total} baris.`
        );
        refreshAll();
      }
    } finally {
      setImporting(false);
    }
  }

  async function downloadExcelTemplate() {
    toast.info(
      "Menyiapkan template Excel...",
      "template-import-pegawai-sipandu.xlsx"
    );
    const res = await downloadFileSafely(
      "/api/admin/users/import/template",
      "template-import-pegawai-sipandu.xlsx"
    );
    if (res.ok) {
      toast.success("Template Excel berhasil diunduh!", res.fileName);
    } else {
      toast.error(
        "Gagal mengunduh template Excel",
        res.error || "Silakan coba lagi."
      );
    }
  }

  // --- TEAMS ---
  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    if (submittingTeamRef.current) return;
    submittingTeamRef.current = true;
    setSubmittingTeam(true);
    setError("");

    try {
      const isTpl = newTeam.formSelection.startsWith("TPL:");
      const formType = isTpl
        ? "CUSTOM_BUILDER"
        : (newTeam.formSelection as "STANDARD" | "SPKRT_2027");
      const formTemplateId = isTpl ? newTeam.formSelection.slice(4) : null;

      const res = await fetch("/api/admin/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          code: newTeam.code,
          name: newTeam.name,
          defaultPerihal: newTeam.defaultPerihal,
          color: newTeam.color,
          formType,
          formTemplateId,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal membuat tim");
        return;
      }
      setNewTeam({
        code: "",
        name: "",
        defaultPerihal: "",
        color: "#0284c7",
        formSelection: "STANDARD",
      });
      flash(`Tim ${data.team.code} berhasil dibuat.`);
      refreshAll();
    } finally {
      submittingTeamRef.current = false;
      setSubmittingTeam(false);
    }
  }

  async function handleChangeTeamFormSelection(
    teamId: string,
    selection: string
  ) {
    const isTpl = selection.startsWith("TPL:");
    const formType = isTpl
      ? "CUSTOM_BUILDER"
      : (selection as "STANDARD" | "SPKRT_2027");
    const formTemplateId = isTpl ? selection.slice(4) : null;

    const res = await fetch(`/api/admin/teams/${teamId}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ formType, formTemplateId }),
    });
    if (res.ok) {
      flash("Template form untuk tim berhasil diperbarui.");
      refreshAll();
    }
  }

  async function handleSaveSettings(e: React.FormEvent) {
    e.preventDefault();
    setSavingSettings(true);
    setError("");
    try {
      const res = await fetch("/api/admin/settings", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(officeHead),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan pengaturan");
        return;
      }
      flash("Pengaturan Kepala BPS berhasil disimpan.");
    } finally {
      setSavingSettings(false);
    }
  }

  function openTeamMemberEditor(t: AdminTeam) {
    const map: Record<string, "NONE" | "MEMBER" | "LEADER"> = {};
    for (const m of t.members) {
      map[m.userId] = m.teamRole;
    }
    setTeamMemberDraft(map);
    setMemberSearch("");
    setMemberFilter("ALL");
    setEditingTeamId(t.id);
  }

  const filteredUsersForTeamEditor = useMemo(() => {
    const q = memberSearch.trim().toLowerCase();
    return users.filter((u) => {
      const role = teamMemberDraft[u.id] || "NONE";
      if (memberFilter === "SELECTED" && role === "NONE") return false;
      if (memberFilter === "LEADER" && role !== "LEADER") return false;
      if (memberFilter === "UNSELECTED" && role !== "NONE") return false;
      if (!q) return true;
      return (
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q) ||
        (u.nip && u.nip.toLowerCase().includes(q)) ||
        (u.jabatan && u.jabatan.toLowerCase().includes(q))
      );
    });
  }, [users, teamMemberDraft, memberSearch, memberFilter]);

  function toggleMemberInTeam(userId: string) {
    setTeamMemberDraft((prev) => {
      const cur = prev[userId] || "NONE";
      return {
        ...prev,
        [userId]: cur === "NONE" ? "MEMBER" : "NONE",
      };
    });
  }

  function toggleLeaderInTeam(userId: string) {
    setTeamMemberDraft((prev) => {
      const cur = prev[userId] || "NONE";
      return {
        ...prev,
        [userId]: cur === "LEADER" ? "MEMBER" : "LEADER",
      };
    });
  }

  function selectAllUsersAsMembers(onlyFiltered: boolean) {
    const targetList = onlyFiltered ? filteredUsersForTeamEditor : users;
    setTeamMemberDraft((prev) => {
      const next = { ...prev };
      for (const u of targetList) {
        // Pertahankan LEADER jika sudah jadi Ketua Tim, sisanya jadi MEMBER
        if (next[u.id] !== "LEADER") {
          next[u.id] = "MEMBER";
        }
      }
      return next;
    });
  }

  function requestClearAllTeamMembers() {
    setConfirmState({
      open: true,
      title: "Kosongkan Semua Anggota Tim?",
      description:
        "Seluruh centang anggota dan Ketua Tim di editor ini akan dibersihkan. Perubahan baru berlaku setelah Anda klik Simpan.",
      confirmLabel: "Ya, Kosongkan",
      variant: "warning",
      onConfirm: () => {
        setTeamMemberDraft({});
      },
    });
  }

  async function saveTeamMembers(teamId: string) {
    if (savingMembers) return;
    setSavingMembers(true);
    try {
      const members = Object.entries(teamMemberDraft)
        .filter(([, r]) => r !== "NONE")
        .map(([userId, teamRole]) => ({
          userId,
          teamRole: teamRole as "LEADER" | "MEMBER",
        }));

      const res = await fetch(`/api/admin/teams/${teamId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ members }),
      });
      if (res.ok) {
        setEditingTeamId(null);
        flash(
          `Daftar anggota & Ketua Tim berhasil disimpan (${members.length} pegawai).`
        );
        refreshAll();
      }
    } finally {
      setSavingMembers(false);
    }
  }

  // --- CALENDAR WARNINGS / BLOCKS ---
  const filteredUsersForBlock = useMemo(() => {
    const q = blockUserSearch.trim().toLowerCase();
    if (!q) return users;
    return users.filter(
      (u) =>
        u.name.toLowerCase().includes(q) ||
        u.username.toLowerCase().includes(q)
    );
  }, [users, blockUserSearch]);

  function toggleBlockUser(userId: string) {
    setSelectedBlockUserIds((prev) =>
      prev.includes(userId)
        ? prev.filter((id) => id !== userId)
        : [...prev, userId]
    );
  }

  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    // Synchronous ref lock mencegah double submit secepat apa pun kliknya
    if (submittingBlockRef.current) return;

    if (newBlock.scope === "USER" && selectedBlockUserIds.length === 0) {
      setError("Pilih minimal 1 pegawai untuk penandaan Per Pegawai.");
      return;
    }

    submittingBlockRef.current = true;
    setSubmittingBlock(true);
    setError("");

    try {
      const res = await fetch("/api/admin/blocks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...newBlock,
          endDate: newBlock.endDate || newBlock.startDate,
          teamId: newBlock.teamId || null,
          targetUserIds:
            newBlock.scope === "USER" ? selectedBlockUserIds : [],
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || "Gagal menyimpan penandaan tanggal");
        return;
      }
      setNewBlock({
        title: "",
        reason: "",
        startDate: "",
        endDate: "",
        scope: "GLOBAL",
        blockType: "FULL_BLOCK",
        teamId: "",
      });
      setSelectedBlockUserIds([]);
      setBlockUserSearch("");
      flash("Penandaan / peringatan tanggal berhasil disimpan.");
      await refreshAll();
    } finally {
      submittingBlockRef.current = false;
      setSubmittingBlock(false);
    }
  }

  function requestDeleteBlock(b: AdminBlock) {
    setConfirmState({
      open: true,
      title: "Hapus Penandaan Tanggal?",
      description: `Peringatan agenda "${b.title}" (${b.startDate === b.endDate ? b.startDate : `${b.startDate} s.d. ${b.endDate}`}) akan dihapus dari kalender pegawai.`,
      confirmLabel: "Ya, Hapus",
      variant: "danger",
      onConfirm: async () => {
        const res = await fetch(`/api/admin/blocks/${b.id}`, {
          method: "DELETE",
        });
        if (res.ok) {
          flash("Penandaan tanggal dihapus.");
          refreshAll();
        }
      },
    });
  }

  // Hitung statistik draft editor tim
  const draftMemberCount = Object.values(teamMemberDraft).filter(
    (r) => r === "MEMBER"
  ).length;
  const draftLeaderCount = Object.values(teamMemberDraft).filter(
    (r) => r === "LEADER"
  ).length;

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmState?.open)}
        title={confirmState?.title || ""}
        description={confirmState?.description || ""}
        confirmLabel={confirmState?.confirmLabel}
        variant={confirmState?.variant}
        loading={confirmLoading}
        onConfirm={runConfirmedAction}
        onCancel={() => setConfirmState(null)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Panel Admin</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Kelola akun pegawai, import massal Excel, tim kegiatan, template
            form, dan penandaan kalender.
          </p>
        </div>
        <Link
          href="/admin/forms"
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs sm:text-sm font-bold shadow-xs self-start transition"
        >
          <Sparkles className="w-4 h-4" />
          Perpustakaan Template Form ({formTemplates.length})
        </Link>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200 pb-3">
        {[
          { id: "users", label: `Pegawai (${users.length})`, icon: Users },
          {
            id: "teams",
            label: `Tim & Kegiatan (${teams.length})`,
            icon: Briefcase,
          },
          {
            id: "blocks",
            label: `Penandaan Kalender (${blocks.length})`,
            icon: AlertTriangle,
          },
          {
            id: "settings",
            label: "Pengaturan Instansi",
            icon: Building2,
          },
        ].map((t) => {
          const Icon = t.icon;
          const active = tab === t.id;
          return (
            <button
              key={t.id}
              onClick={() => setTab(t.id as typeof tab)}
              className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition cursor-pointer ${
                active
                  ? "bg-slate-900 text-white"
                  : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-50"
              }`}
            >
              <Icon className="w-4 h-4" />
              {t.label}
            </button>
          );
        })}
      </div>

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="py-16 flex justify-center text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin" />
        </div>
      ) : null}

      {/* TAB 1: PEGAWAI & IMPORT EXCEL */}
      {!loading && tab === "users" && (
        <div className="space-y-6">
          {/* Import Massal Card */}
          <div className="bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl border border-sky-200 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-700" />
                  Import Massal Pegawai (Excel .xlsx)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Kolom:{" "}
                  <code>username, password, nama, nip, jabatan, role, tim</code>{" "}
                  (contoh kolom tim: <code>SPKRT:LEADER;SE2026</code>)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadExcelTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Template Excel
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer">
                  {importing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload Excel (.xlsx)
                  <input
                    type="file"
                    accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
                    className="hidden"
                    disabled={importing}
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      if (f) handleImportFile(f);
                      e.target.value = "";
                    }}
                  />
                </label>
              </div>
            </div>

            {importResult && (
              <div className="bg-white rounded-xl border border-sky-200 p-3.5 text-xs space-y-1.5">
                <div className="font-bold text-slate-800">
                  Hasil Import: {importResult.created} dibuat ·{" "}
                  {importResult.skipped} dilewati (username sudah ada) ·{" "}
                  {importResult.errors.length} gagal (dari {importResult.total}{" "}
                  baris)
                </div>
                {importResult.errors.length > 0 && (
                  <ul className="list-disc pl-4 text-red-600 space-y-0.5">
                    {importResult.errors.map((er, i) => (
                      <li key={i}>
                        Baris {er.row} ({er.username}): {er.message}
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            )}
          </div>

          {/* Tambah Pegawai Satuan */}
          <form
            onSubmit={handleCreateUser}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <UserPlus className="w-4 h-4 text-sky-700" />
              Tambah Pegawai Baru
            </h2>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Username (min 5 karakter, tanpa spasi) *"
                value={newUser.username}
                onChange={(e) =>
                  setNewUser({ ...newUser, username: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Password awal (min 5 karakter) *"
                value={newUser.password}
                onChange={(e) =>
                  setNewUser({ ...newUser, password: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Nama Lengkap *"
                value={newUser.name}
                onChange={(e) =>
                  setNewUser({ ...newUser, name: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="NIP (opsional)"
                value={newUser.nip}
                onChange={(e) =>
                  setNewUser({ ...newUser, nip: e.target.value })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Jabatan (opsional)"
                value={newUser.jabatan}
                onChange={(e) =>
                  setNewUser({ ...newUser, jabatan: e.target.value })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newUser.role}
                onChange={(e) =>
                  setNewUser({
                    ...newUser,
                    role: e.target.value as typeof newUser.role,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="PEGAWAI">Role: Pegawai</option>
                <option value="PIMPINAN">Role: Pimpinan (Kepala)</option>
                <option value="ADMIN">Role: Admin</option>
              </select>
            </div>

            {teams.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-slate-600 mb-2">
                  Masukkan ke Tim Kegiatan (opsional):
                </div>
                <div className="flex flex-wrap gap-2">
                  {teams.map((t) => (
                    <div
                      key={t.id}
                      className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 bg-slate-50 text-xs"
                    >
                      <span className="font-semibold text-slate-700">
                        {t.code}
                      </span>
                      <select
                        value={selectedUserTeams[t.id] || "NONE"}
                        onChange={(e) =>
                          setSelectedUserTeams({
                            ...selectedUserTeams,
                            [t.id]: e.target.value as
                              | "NONE"
                              | "MEMBER"
                              | "LEADER",
                          })
                        }
                        className="rounded-lg border border-slate-300 bg-white px-2 py-0.5 text-xs"
                      >
                        <option value="NONE">Tidak ikut</option>
                        <option value="MEMBER">Anggota</option>
                        <option value="LEADER">Ketua Tim</option>
                      </select>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <button
              type="submit"
              disabled={submittingUser}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {submittingUser ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {submittingUser ? "Menyimpan..." : "Simpan Pegawai"}
            </button>
          </form>

          {/* Daftar Pegawai */}
          <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-500 uppercase">
                <tr>
                  <th className="px-4 py-3">Pegawai</th>
                  <th className="px-4 py-3">Role</th>
                  <th className="px-4 py-3">Tim Kegiatan</th>
                  <th className="px-4 py-3 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {users.map((u) => (
                  <tr key={u.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {u.name}
                      </div>
                      <div className="text-xs text-slate-500">
                        @{u.username}
                        {u.nip ? ` · NIP ${u.nip}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          u.role === "ADMIN"
                            ? "bg-purple-100 text-purple-800"
                            : u.role === "PIMPINAN"
                              ? "bg-amber-100 text-amber-800"
                              : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-1.5">
                        {u.teams.length === 0 ? (
                          <span className="text-xs text-slate-400">-</span>
                        ) : (
                          u.teams.map((tm) => (
                            <span
                              key={tm.teamId}
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-sky-50 text-sky-800 border border-sky-200"
                            >
                              {tm.teamCode}
                              {tm.teamRole === "LEADER" && (
                                <span className="text-[9px] bg-sky-700 text-white px-1 rounded">
                                  KETUA
                                </span>
                              )}
                            </span>
                          ))
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          onClick={() => handleResetPassword(u)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-sky-700 hover:bg-sky-50 cursor-pointer"
                          title="Reset Password"
                        >
                          <KeyRound className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => requestDeleteUser(u)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Hapus Akun"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: TIM & KEGIATAN (EFFICIENT 40+ MEMBER EDITOR) */}
      {!loading && tab === "teams" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateTeam}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h2 className="font-bold text-slate-900">
              Tambah Tim / Kegiatan Baru
            </h2>
            <div className="grid sm:grid-cols-4 gap-3">
              <input
                type="text"
                placeholder="Kode (mis: SPKRT) *"
                value={newTeam.code}
                onChange={(e) =>
                  setNewTeam({ ...newTeam, code: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm uppercase"
              />
              <input
                type="text"
                placeholder="Nama Kegiatan *"
                value={newTeam.name}
                onChange={(e) =>
                  setNewTeam({ ...newTeam, name: e.target.value })
                }
                required
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div className="flex items-center gap-2">
                <input
                  type="color"
                  value={newTeam.color}
                  onChange={(e) =>
                    setNewTeam({ ...newTeam, color: e.target.value })
                  }
                  className="h-10 w-12 rounded-lg border border-slate-300 cursor-pointer"
                />
                <span className="text-xs text-slate-500">Warna Badge</span>
              </div>
            </div>
            <div className="grid sm:grid-cols-3 gap-3">
              <input
                type="text"
                placeholder="Template Perihal Default (mis: Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan SPKRT) *"
                value={newTeam.defaultPerihal}
                onChange={(e) =>
                  setNewTeam({ ...newTeam, defaultPerihal: e.target.value })
                }
                required
                className="sm:col-span-2 rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <select
                value={newTeam.formSelection}
                onChange={(e) =>
                  setNewTeam({
                    ...newTeam,
                    formSelection: e.target.value,
                  })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
              >
                <option value="STANDARD">Form: Standar (Narasi Bebas)</option>
                <option value="SPKRT_2027">
                  Form: Kuesioner Resmi SPKRT 2027
                </option>
                {formTemplates.length > 0 && (
                  <optgroup label="Template Form Buatan Sendiri">
                    {formTemplates.map((ft) => (
                      <option key={ft.id} value={`TPL:${ft.id}`}>
                        Template: {ft.name}
                      </option>
                    ))}
                  </optgroup>
                )}
              </select>
            </div>
            <button
              type="submit"
              disabled={submittingTeam}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {submittingTeam ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {submittingTeam ? "Menyimpan..." : "Tambah Tim"}
            </button>
          </form>

          <div className="grid gap-4">
            {teams.map((t) => {
              const leaders = t.members.filter((m) => m.teamRole === "LEADER");
              const memberCount = t.members.length;
              const isOpen = editingTeamId === t.id;

              return (
                <div
                  key={t.id}
                  className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                          style={{ backgroundColor: t.color }}
                        >
                          {t.code}
                        </span>
                        <h3 className="font-bold text-slate-900">{t.name}</h3>
                        <select
                          value={
                            t.formType === "CUSTOM_BUILDER" && t.formTemplateId
                              ? `TPL:${t.formTemplateId}`
                              : t.formType === "SPKRT_2027"
                                ? "SPKRT_2027"
                                : "STANDARD"
                          }
                          onChange={(e) =>
                            handleChangeTeamFormSelection(t.id, e.target.value)
                          }
                          className="rounded-lg border border-sky-200 bg-sky-50 px-2 py-0.5 text-[11px] font-semibold text-sky-900 cursor-pointer"
                          title="Pilih Template Form Pengisian LHP"
                        >
                          <option value="STANDARD">Form: Standar</option>
                          <option value="SPKRT_2027">
                            Form: Resmi SPKRT 2027
                          </option>
                          {formTemplates.length > 0 && (
                            <optgroup label="Template Form Buatan Sendiri">
                              {formTemplates.map((ft) => (
                                <option key={ft.id} value={`TPL:${ft.id}`}>
                                  Template: {ft.name}
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </select>
                        {t.formType === "CUSTOM_BUILDER" && t.formTemplateId && (
                          <Link
                            href={`/admin/forms/${t.formTemplateId}`}
                            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-50 border border-indigo-200 hover:bg-indigo-100 text-indigo-800 text-[11px] font-bold"
                          >
                            Edit Template
                            <ExternalLink className="w-3 h-3" />
                          </Link>
                        )}
                        <span className="text-xs text-slate-500">
                          ({memberCount} pegawai · {leaders.length} ketua)
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 mt-1">
                        Default Perihal: {t.defaultPerihal}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        isOpen
                          ? setEditingTeamId(null)
                          : openTeamMemberEditor(t)
                      }
                      className={`px-3.5 py-2 rounded-xl text-xs font-semibold cursor-pointer self-start transition ${
                        isOpen
                          ? "bg-slate-900 text-white"
                          : "border border-slate-300 bg-white hover:bg-slate-50 text-slate-700"
                      }`}
                    >
                      {isOpen
                        ? "Tutup Editor"
                        : `Kelola Anggota & Ketua (${memberCount})`}
                    </button>
                  </div>

                  {/* Preview ringkas anggota */}
                  {!isOpen && t.members.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {t.members.slice(0, 12).map((m) => (
                        <span
                          key={m.userId}
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium ${
                            m.teamRole === "LEADER"
                              ? "bg-sky-700 text-white font-semibold"
                              : "bg-slate-100 text-slate-700"
                          }`}
                        >
                          {m.teamRole === "LEADER" && (
                            <Crown className="w-3 h-3 text-amber-300" />
                          )}
                          {m.userName}
                        </span>
                      ))}
                      {t.members.length > 12 && (
                        <span className="px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-200 text-slate-600">
                          +{t.members.length - 12} pegawai lainnya
                        </span>
                      )}
                    </div>
                  )}

                  {/* Efficient Bulk Editor untuk 40+ Pegawai */}
                  {isOpen && (
                    <div className="pt-4 border-t border-slate-200 space-y-3">
                      {/* Search + Bulk Actions */}
                      <div className="flex flex-col md:flex-row gap-2.5 md:items-center justify-between">
                        <div className="relative flex-1 max-w-sm">
                          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                          <input
                            type="text"
                            value={memberSearch}
                            onChange={(e) => setMemberSearch(e.target.value)}
                            placeholder="Cari nama, username, atau NIP..."
                            className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-xs focus:ring-2 focus:ring-sky-600 focus:outline-none"
                          />
                        </div>

                        <div className="flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => selectAllUsersAsMembers(false)}
                            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 hover:bg-sky-100 text-xs font-semibold cursor-pointer"
                          >
                            <UserCheck className="w-3.5 h-3.5" />
                            Pilih Semua ({users.length})
                          </button>
                          {memberSearch.trim() !== "" && (
                            <button
                              type="button"
                              onClick={() => selectAllUsersAsMembers(true)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-800 hover:bg-emerald-100 text-xs font-semibold cursor-pointer"
                            >
                              Pilih Hasil Cari (
                              {filteredUsersForTeamEditor.length})
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={requestClearAllTeamMembers}
                            className="px-3 py-1.5 rounded-lg border border-slate-200 text-slate-600 hover:bg-rose-50 hover:text-rose-700 hover:border-rose-200 text-xs font-semibold cursor-pointer"
                          >
                            Kosongkan Semua
                          </button>
                        </div>
                      </div>

                      {/* Quick Filter Pills */}
                      <div className="flex flex-wrap items-center gap-1.5 text-xs">
                        {(
                          [
                            { id: "ALL", label: `Semua (${users.length})` },
                            {
                              id: "SELECTED",
                              label: `Terpilih (${draftMemberCount + draftLeaderCount})`,
                            },
                            {
                              id: "LEADER",
                              label: `Ketua Tim (${draftLeaderCount})`,
                            },
                            {
                              id: "UNSELECTED",
                              label: `Belum Masuk (${users.length - draftMemberCount - draftLeaderCount})`,
                            },
                          ] as const
                        ).map((f) => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => setMemberFilter(f.id)}
                            className={`px-2.5 py-1 rounded-full font-semibold cursor-pointer transition ${
                              memberFilter === f.id
                                ? "bg-slate-800 text-white"
                                : "bg-slate-100 text-slate-600 hover:bg-slate-200"
                            }`}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>

                      {/* Scrollable 1-Click Checklist */}
                      <div className="max-h-72 overflow-y-auto rounded-xl border border-slate-200 divide-y divide-slate-100 bg-slate-50/40">
                        {filteredUsersForTeamEditor.length === 0 ? (
                          <div className="py-8 text-center text-xs text-slate-400">
                            Tidak ada pegawai yang cocok dengan filter.
                          </div>
                        ) : (
                          filteredUsersForTeamEditor.map((u) => {
                            const role = teamMemberDraft[u.id] || "NONE";
                            const selected = role !== "NONE";
                            const isLeader = role === "LEADER";

                            return (
                              <div
                                key={u.id}
                                className={`flex items-center justify-between gap-3 px-3.5 py-2.5 transition ${
                                  isLeader
                                    ? "bg-sky-50/90"
                                    : selected
                                      ? "bg-white"
                                      : "hover:bg-white/80"
                                }`}
                              >
                                <label className="flex items-center gap-3 flex-1 min-w-0 cursor-pointer">
                                  <input
                                    type="checkbox"
                                    checked={selected}
                                    onChange={() => toggleMemberInTeam(u.id)}
                                    className="w-4 h-4 rounded border-slate-300 text-sky-700 focus:ring-sky-600 cursor-pointer"
                                  />
                                  <div className="min-w-0">
                                    <div className="text-xs font-semibold text-slate-900 truncate">
                                      {u.name}
                                    </div>
                                    <div className="text-[11px] text-slate-500 truncate">
                                      @{u.username}
                                      {u.jabatan ? ` · ${u.jabatan}` : ""}
                                    </div>
                                  </div>
                                </label>

                                <button
                                  type="button"
                                  onClick={() => toggleLeaderInTeam(u.id)}
                                  title={
                                    isLeader
                                      ? "Turunkan ke Anggota Biasa"
                                      : "Jadikan Ketua Tim (Akses Monitoring)"
                                  }
                                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer shrink-0 ${
                                    isLeader
                                      ? "bg-amber-500 text-white shadow-xs"
                                      : "border border-slate-200 bg-white text-slate-500 hover:border-amber-400 hover:text-amber-700"
                                  }`}
                                >
                                  <Crown className="w-3.5 h-3.5" />
                                  {isLeader ? "Ketua Tim" : "Jadikan Ketua"}
                                </button>
                              </div>
                            );
                          })
                        )}
                      </div>

                      {/* Footer Save Bar */}
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pt-1">
                        <div className="text-xs text-slate-600">
                          Terpilih:{" "}
                          <strong className="text-slate-900">
                            {draftMemberCount} Anggota
                          </strong>{" "}
                          ·{" "}
                          <strong className="text-amber-700">
                            {draftLeaderCount} Ketua Tim
                          </strong>
                        </div>
                        <button
                          type="button"
                          disabled={savingMembers}
                          onClick={() => saveTeamMembers(t.id)}
                          className="inline-flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-xs font-semibold cursor-pointer"
                        >
                          {savingMembers ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Check className="w-3.5 h-3.5" />
                          )}
                          {savingMembers
                            ? "Menyimpan..."
                            : "Simpan Anggota Tim"}
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: PENANDAAN KALENDER (SOFT WARNING + MULTI-SELECT PEGAWAI) */}
      {!loading && tab === "blocks" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateBlock}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <div>
              <h2 className="font-bold text-slate-900">
                Tandai Tanggal Kegiatan di Kalender (Mode Peringatan)
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Tanggal yang ditandai akan memunculkan{" "}
                <strong>peringatan (warning)</strong> pada kalender &amp; form
                LHP pegawai. Pegawai tetap diperbolehkan membuat LHP jika
                mendapat penugasan khusus di tanggal tersebut.
              </p>
            </div>

            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Judul Kegiatan / Agenda (mis: Rapat Dinas) *"
                value={newBlock.title}
                onChange={(e) =>
                  setNewBlock({ ...newBlock, title: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Keterangan tambahan (opsional)"
                value={newBlock.reason}
                onChange={(e) =>
                  setNewBlock({ ...newBlock, reason: e.target.value })
                }
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tanggal Mulai *
                </label>
                <input
                  type="date"
                  value={newBlock.startDate}
                  onChange={(e) =>
                    setNewBlock({
                      ...newBlock,
                      startDate: e.target.value,
                      endDate: newBlock.endDate || e.target.value,
                    })
                  }
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Tanggal Selesai *
                </label>
                <input
                  type="date"
                  value={newBlock.endDate}
                  min={newBlock.startDate}
                  onChange={(e) =>
                    setNewBlock({ ...newBlock, endDate: e.target.value })
                  }
                  required
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Berlaku Untuk (Scope)
                </label>
                <select
                  value={newBlock.scope}
                  onChange={(e) =>
                    setNewBlock({
                      ...newBlock,
                      scope: e.target.value as typeof newBlock.scope,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="GLOBAL">Global (Semua Pegawai)</option>
                  <option value="TEAM">Per Tim Kegiatan</option>
                  <option value="USER">
                    Per Pegawai Tertentu (Bisa Pilih Banyak)
                  </option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Jenis Peringatan
                </label>
                <select
                  value={newBlock.blockType}
                  onChange={(e) =>
                    setNewBlock({
                      ...newBlock,
                      blockType: e.target.value as typeof newBlock.blockType,
                    })
                  }
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                >
                  <option value="FULL_BLOCK">
                    Peringatan Agenda Umum (Warning)
                  </option>
                  <option value="TEAM_ONLY">
                    Prioritas Kegiatan Tim Tertentu (Warning)
                  </option>
                </select>
              </div>

              {(newBlock.scope === "TEAM" ||
                newBlock.blockType === "TEAM_ONLY") && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Pilih Tim / Kegiatan *
                  </label>
                  <select
                    value={newBlock.teamId}
                    onChange={(e) =>
                      setNewBlock({ ...newBlock, teamId: e.target.value })
                    }
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Pilih Tim --</option>
                    {teams.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.code} — {t.name}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Multi-Select Pegawai */}
              {newBlock.scope === "USER" && (
                <div className="sm:col-span-2 space-y-2.5 rounded-xl border border-slate-200 bg-slate-50/70 p-3.5">
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <label className="text-xs font-bold text-slate-700">
                      Pilih Pegawai ({selectedBlockUserIds.length} dipilih) *
                    </label>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedBlockUserIds(
                            filteredUsersForBlock.map((u) => u.id)
                          )
                        }
                        className="px-2.5 py-1 rounded-lg bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-semibold hover:bg-sky-100 cursor-pointer"
                      >
                        Pilih Semua ({filteredUsersForBlock.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setSelectedBlockUserIds([])}
                        className="px-2.5 py-1 rounded-lg border border-slate-200 bg-white text-slate-600 text-[11px] font-semibold hover:bg-slate-100 cursor-pointer"
                      >
                        Bersihkan
                      </button>
                    </div>
                  </div>

                  {/* Selected Chips */}
                  {selectedBlockUserIds.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedBlockUserIds.map((uid) => {
                        const u = users.find((x) => x.id === uid);
                        if (!u) return null;
                        return (
                          <span
                            key={uid}
                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-sky-700 text-white"
                          >
                            {u.name}
                            <button
                              type="button"
                              onClick={() => toggleBlockUser(uid)}
                              className="hover:text-sky-200 cursor-pointer"
                            >
                              <X className="w-3 h-3" />
                            </button>
                          </span>
                        );
                      })}
                    </div>
                  )}

                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type="text"
                      value={blockUserSearch}
                      onChange={(e) => setBlockUserSearch(e.target.value)}
                      placeholder="Cari nama atau username pegawai..."
                      className="w-full rounded-lg border border-slate-300 bg-white pl-8 pr-3 py-1.5 text-xs focus:ring-2 focus:ring-sky-600 focus:outline-none"
                    />
                  </div>

                  <div className="max-h-48 overflow-y-auto grid sm:grid-cols-2 md:grid-cols-3 gap-1.5">
                    {filteredUsersForBlock.map((u) => {
                      const checked = selectedBlockUserIds.includes(u.id);
                      return (
                        <label
                          key={u.id}
                          className={`flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer transition ${
                            checked
                              ? "border-sky-500 bg-sky-50 text-sky-900 font-semibold"
                              : "border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleBlockUser(u.id)}
                            className="rounded border-slate-300 text-sky-700 cursor-pointer"
                          />
                          <span className="truncate">{u.name}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="submit"
              disabled={submittingBlock}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
            >
              {submittingBlock ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Plus className="w-4 h-4" />
              )}
              {submittingBlock ? "Menyimpan..." : "Simpan Penandaan Tanggal"}
            </button>
          </form>

          <div className="grid gap-3">
            {blocks.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Belum ada penandaan kalender aktif.
              </div>
            ) : (
              blocks.map((b) => {
                const targets = b.targetUsers || [];
                return (
                  <div
                    key={b.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800">
                          {b.blockType === "TEAM_ONLY"
                            ? `PRIORITAS ${b.teamCode || "TIM"}`
                            : "WARNING AGENDA"}
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                          {b.scope === "GLOBAL"
                            ? "Semua Pegawai"
                            : b.scope === "TEAM"
                              ? `Tim: ${b.teamCode}`
                              : targets.length > 0
                                ? `Pegawai (${targets.length}): ${targets
                                    .slice(0, 3)
                                    .map((x) => x.name)
                                    .join(", ")}${
                                    targets.length > 3
                                      ? ` +${targets.length - 3} lainnya`
                                      : ""
                                  }`
                                : `Pegawai: ${b.targetUserName || "-"}`}
                        </span>
                        <span className="text-xs font-semibold text-slate-600">
                          {b.startDate === b.endDate
                            ? b.startDate
                            : `${b.startDate} s.d. ${b.endDate}`}
                        </span>
                      </div>
                      <div className="font-bold text-slate-900">{b.title}</div>
                      {b.reason && (
                        <div className="text-xs text-slate-500">{b.reason}</div>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={() => requestDeleteBlock(b)}
                      className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer shrink-0"
                      title="Hapus penandaan"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* TAB 4: PENGATURAN INSTANSI (KEPALA BPS) */}
      {!loading && tab === "settings" && (
        <form
          onSubmit={handleSaveSettings}
          className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs max-w-2xl space-y-4"
        >
          <div>
            <h2 className="font-bold text-slate-900 flex items-center gap-2">
              <Building2 className="w-4 h-4 text-sky-700" />
              Pejabat Penanda Tangan (Mengetahui)
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Nama, jabatan, dan NIP ini otomatis ditampilkan pada blok{" "}
              <strong>Mengetahui</strong> di halaman 2 Form Pengawasan SPKRT
              2027 (DOCX &amp; PDF).
            </p>
          </div>

          <div className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Jabatan Pimpinan
              </label>
              <input
                type="text"
                value={officeHead.headOfficeTitle}
                onChange={(e) =>
                  setOfficeHead({
                    ...officeHead,
                    headOfficeTitle: e.target.value,
                  })
                }
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Nama Lengkap &amp; Gelar Kepala BPS
              </label>
              <input
                type="text"
                value={officeHead.headOfficeName}
                onChange={(e) =>
                  setOfficeHead({
                    ...officeHead,
                    headOfficeName: e.target.value,
                  })
                }
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                NIP Kepala BPS
              </label>
              <input
                type="text"
                value={officeHead.headOfficeNip}
                onChange={(e) =>
                  setOfficeHead({
                    ...officeHead,
                    headOfficeNip: e.target.value,
                  })
                }
                required
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
          >
            {savingSettings ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Simpan Pengaturan
          </button>
        </form>
      )}
    </div>
  );
}
