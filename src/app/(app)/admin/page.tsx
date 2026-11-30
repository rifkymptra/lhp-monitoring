"use client";

import { useEffect, useState } from "react";
import {
  CalendarOff,
  Check,
  Download,
  Loader2,
  Plus,
  Trash2,
  Upload,
  Users,
  Briefcase,
  UserPlus,
  KeyRound,
} from "lucide-react";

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
}

export default function AdminPage() {
  const [tab, setTab] = useState<"users" | "teams" | "blocks">("users");
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [teams, setTeams] = useState<AdminTeam[]>([]);
  const [blocks, setBlocks] = useState<AdminBlock[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");

  // Form tambah pegawai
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

  // Import CSV/Excel
  const [importing, setImporting] = useState(false);
  const [importResult, setImportResult] = useState<{
    total: number;
    created: number;
    skipped: number;
    errors: Array<{ row: number; username: string; message: string }>;
  } | null>(null);

  // Form tambah tim
  const [newTeam, setNewTeam] = useState({
    code: "",
    name: "",
    defaultPerihal: "",
    color: "#0284c7",
  });

  // Form edit anggota tim
  const [editingTeamId, setEditingTeamId] = useState<string | null>(null);
  const [teamMemberDraft, setTeamMemberDraft] = useState<
    Record<string, "NONE" | "MEMBER" | "LEADER">
  >({});

  // Form tambah blokir kalender
  const [newBlock, setNewBlock] = useState({
    title: "",
    reason: "",
    startDate: "",
    endDate: "",
    scope: "GLOBAL" as "GLOBAL" | "TEAM" | "USER",
    blockType: "FULL_BLOCK" as "FULL_BLOCK" | "TEAM_ONLY",
    teamId: "",
    targetUserId: "",
  });

  async function refreshAll() {
    setLoading(true);
    try {
      const [uRes, tRes, bRes] = await Promise.all([
        fetch("/api/admin/users"),
        fetch("/api/admin/teams"),
        fetch("/api/admin/blocks"),
      ]);
      if (uRes.ok) setUsers((await uRes.json()).users || []);
      if (tRes.ok) setTeams((await tRes.json()).teams || []);
      if (bRes.ok) setBlocks((await bRes.json()).blocks || []);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    refreshAll();
  }, []);

  function flash(msg: string) {
    setError("");
    setNotice(msg);
    setTimeout(() => setNotice(""), 4000);
  }

  // --- USERS ---
  async function handleCreateUser(e: React.FormEvent) {
    e.preventDefault();
    setError("");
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
  }

  async function handleResetPassword(u: AdminUser) {
    const pw = prompt(
      `Masukkan password baru untuk ${u.name} (@${u.username}):`
    );
    if (!pw || pw.length < 6) {
      if (pw !== null) alert("Password minimal 6 karakter.");
      return;
    }
    const res = await fetch(`/api/admin/users/${u.id}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ newPassword: pw }),
    });
    if (res.ok) flash(`Password @${u.username} berhasil direset.`);
  }

  async function handleDeleteUser(u: AdminUser) {
    if (!confirm(`Hapus akun ${u.name} (@${u.username})?`)) return;
    const res = await fetch(`/api/admin/users/${u.id}`, { method: "DELETE" });
    if (res.ok) {
      flash(`Akun @${u.username} dihapus.`);
      refreshAll();
    } else {
      const d = await res.json();
      setError(d.error || "Gagal menghapus akun");
    }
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
        setError(data.error || "Gagal import file");
      } else {
        setImportResult(data);
        refreshAll();
      }
    } finally {
      setImporting(false);
    }
  }

  function downloadCsvTemplate() {
    const csv = [
      "username,password,nama,nip,jabatan,role,tim",
      "budi.santoso,Sipandu2026!,Budi Santoso,199001012015011001,Statistisi Muda,PEGAWAI,SPKRT:LEADER;SE2026",
      "siti.rahma,Sipandu2026!,Siti Rahmawati,199505122020122003,Statistisi Pertama,PEGAWAI,SPKRT",
      "kepala.bps,Sipandu2026!,Kepala BPS Kabupaten Garut,197501011999031002,Kepala BPS,PIMPINAN,",
    ].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "template-import-pegawai-sipandu.csv";
    a.click();
    URL.revokeObjectURL(url);
  }

  // --- TEAMS ---
  async function handleCreateTeam(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/teams", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(newTeam),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal membuat tim");
      return;
    }
    setNewTeam({ code: "", name: "", defaultPerihal: "", color: "#0284c7" });
    flash(`Tim ${data.team.code} berhasil dibuat.`);
    refreshAll();
  }

  function openTeamMemberEditor(t: AdminTeam) {
    const map: Record<string, "NONE" | "MEMBER" | "LEADER"> = {};
    for (const m of t.members) {
      map[m.userId] = m.teamRole;
    }
    setTeamMemberDraft(map);
    setEditingTeamId(t.id);
  }

  async function saveTeamMembers(teamId: string) {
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
      flash("Daftar anggota & Ketua Tim berhasil diperbarui.");
      refreshAll();
    }
  }

  // --- BLOCKS ---
  async function handleCreateBlock(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    const res = await fetch("/api/admin/blocks", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        ...newBlock,
        endDate: newBlock.endDate || newBlock.startDate,
        teamId: newBlock.teamId || null,
        targetUserId: newBlock.targetUserId || null,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.error || "Gagal menambahkan blokir tanggal");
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
      targetUserId: "",
    });
    flash("Blokir tanggal berhasil disimpan.");
    refreshAll();
  }

  async function handleDeleteBlock(id: string) {
    const res = await fetch(`/api/admin/blocks/${id}`, { method: "DELETE" });
    if (res.ok) {
      flash("Blokir tanggal dihapus.");
      refreshAll();
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Panel Admin</h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Kelola akun pegawai, import massal CSV/Excel, tim kegiatan, dan kunci
          tanggal kalender.
        </p>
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
            label: `Blokir Kalender (${blocks.length})`,
            icon: CalendarOff,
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
          <Check className="w-4 h-4" /> {notice}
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

      {/* TAB 1: PEGAWAI & IMPORT CSV/EXCEL */}
      {!loading && tab === "users" && (
        <div className="space-y-6">
          {/* Import Massal Card */}
          <div className="bg-gradient-to-r from-sky-50 to-indigo-50 rounded-2xl border border-sky-200 p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-bold text-slate-900 flex items-center gap-2">
                  <Upload className="w-4 h-4 text-sky-700" />
                  Import Massal Pegawai (CSV / Excel)
                </h2>
                <p className="text-xs text-slate-600 mt-0.5">
                  Kolom: <code>username, password, nama, nip, jabatan, role, tim</code>{" "}
                  (contoh kolom tim: <code>SPKRT:LEADER;SE2026</code>)
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={downloadCsvTemplate}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white border border-sky-200 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" />
                  Download Template CSV
                </button>
                <label className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer">
                  {importing ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Upload className="w-3.5 h-3.5" />
                  )}
                  Upload CSV / Excel
                  <input
                    type="file"
                    accept=".csv,.xlsx,.xls"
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
                placeholder="Username (tanpa spasi) *"
                value={newUser.username}
                onChange={(e) =>
                  setNewUser({ ...newUser, username: e.target.value })
                }
                required
                className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
              <input
                type="text"
                placeholder="Password awal (min 6 char) *"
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
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Simpan Pegawai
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
                          onClick={() => handleDeleteUser(u)}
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

      {/* TAB 2: TIM & KEGIATAN */}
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
            <input
              type="text"
              placeholder="Template Perihal Default (mis: Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan SPKRT) *"
              value={newTeam.defaultPerihal}
              onChange={(e) =>
                setNewTeam({ ...newTeam, defaultPerihal: e.target.value })
              }
              required
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Tambah Tim
            </button>
          </form>

          <div className="grid gap-4">
            {teams.map((t) => (
              <div
                key={t.id}
                className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span
                        className="px-2.5 py-0.5 rounded-full text-xs font-bold text-white"
                        style={{ backgroundColor: t.color }}
                      >
                        {t.code}
                      </span>
                      <h3 className="font-bold text-slate-900">{t.name}</h3>
                    </div>
                    <p className="text-xs text-slate-500 mt-1">
                      Default Perihal: {t.defaultPerihal}
                    </p>
                  </div>
                  <button
                    onClick={() =>
                      editingTeamId === t.id
                        ? setEditingTeamId(null)
                        : openTeamMemberEditor(t)
                    }
                    className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold hover:bg-slate-50 cursor-pointer self-start"
                  >
                    {editingTeamId === t.id
                      ? "Tutup"
                      : `Atur Anggota & Ketua (${t.members.length})`}
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {t.members.map((m) => (
                    <span
                      key={m.userId}
                      className={`px-2.5 py-1 rounded-full text-xs font-medium ${
                        m.teamRole === "LEADER"
                          ? "bg-sky-700 text-white font-semibold"
                          : "bg-slate-100 text-slate-700"
                      }`}
                    >
                      {m.userName} {m.teamRole === "LEADER" ? "(Ketua)" : ""}
                    </span>
                  ))}
                </div>

                {editingTeamId === t.id && (
                  <div className="pt-3 border-t border-slate-100 space-y-3">
                    <div className="grid sm:grid-cols-2 md:grid-cols-3 gap-2">
                      {users.map((u) => (
                        <div
                          key={u.id}
                          className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 px-3 py-2 text-xs"
                        >
                          <span className="font-medium truncate">{u.name}</span>
                          <select
                            value={teamMemberDraft[u.id] || "NONE"}
                            onChange={(e) =>
                              setTeamMemberDraft({
                                ...teamMemberDraft,
                                [u.id]: e.target.value as
                                  | "NONE"
                                  | "MEMBER"
                                  | "LEADER",
                              })
                            }
                            className="rounded-lg border border-slate-300 px-1.5 py-1 text-xs bg-white"
                          >
                            <option value="NONE">-</option>
                            <option value="MEMBER">Anggota</option>
                            <option value="LEADER">Ketua Tim</option>
                          </select>
                        </div>
                      ))}
                    </div>
                    <button
                      onClick={() => saveTeamMembers(t.id)}
                      className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Simpan Anggota Tim
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: BLOKIR KALENDER */}
      {!loading && tab === "blocks" && (
        <div className="space-y-6">
          <form
            onSubmit={handleCreateBlock}
            className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4"
          >
            <h2 className="font-bold text-slate-900">
              Tandai / Blokir Tanggal di Kalender
            </h2>
            <div className="grid sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Judul Kegiatan / Alasan Blokir *"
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
                  <option value="USER">Per Pegawai Tertentu</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-600 mb-1">
                  Jenis Aturan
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
                    Blokir Penuh (Tidak boleh buat LHP sama sekali)
                  </option>
                  <option value="TEAM_ONLY">
                    Khusus Kegiatan (Hanya boleh buat LHP tim terpilih)
                  </option>
                </select>
              </div>

              {(newBlock.scope === "TEAM" ||
                newBlock.blockType === "TEAM_ONLY") && (
                <div>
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

              {newBlock.scope === "USER" && (
                <div>
                  <label className="block text-xs font-semibold text-slate-600 mb-1">
                    Pilih Pegawai *
                  </label>
                  <select
                    value={newBlock.targetUserId}
                    onChange={(e) =>
                      setNewBlock({ ...newBlock, targetUserId: e.target.value })
                    }
                    required
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
                  >
                    <option value="">-- Pilih Pegawai --</option>
                    {users.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.name} (@{u.username})
                      </option>
                    ))}
                  </select>
                </div>
              )}
            </div>

            <button
              type="submit"
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-sm font-semibold cursor-pointer"
            >
              <Plus className="w-4 h-4" /> Simpan Blokir Tanggal
            </button>
          </form>

          <div className="grid gap-3">
            {blocks.length === 0 ? (
              <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-8 text-center text-sm text-slate-500">
                Belum ada blokir kalender aktif.
              </div>
            ) : (
              blocks.map((b) => (
                <div
                  key={b.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 flex items-center justify-between gap-4"
                >
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-bold ${
                          b.blockType === "FULL_BLOCK"
                            ? "bg-rose-100 text-rose-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {b.blockType === "FULL_BLOCK"
                          ? "BLOKIR PENUH"
                          : `KHUSUS ${b.teamCode || "TIM"}`}
                      </span>
                      <span className="px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-700">
                        {b.scope === "GLOBAL"
                          ? "Semua Pegawai"
                          : b.scope === "TEAM"
                            ? `Tim: ${b.teamCode}`
                            : `Pegawai: ${b.targetUserName}`}
                      </span>
                      <span className="text-xs font-semibold text-slate-600">
                        {b.startDate === b.endDate
                          ? b.startDate
                          : `${b.startDate} s.d. ${b.endDate}`}
                      </span>
                    </div>
                    <div className="font-bold text-slate-900 mt-1">
                      {b.title}
                    </div>
                    {b.reason && (
                      <div className="text-xs text-slate-500">{b.reason}</div>
                    )}
                  </div>
                  <button
                    onClick={() => handleDeleteBlock(b.id)}
                    className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
