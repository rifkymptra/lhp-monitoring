"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  ArrowLeft,
  Check,
  Copy,
  FilePlus2,
  Loader2,
  Pencil,
  Sparkles,
  Trash2,
} from "lucide-react";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";
import { formatIndonesianDateTime } from "@/lib/utils";
import type { CustomFormSchema } from "@/lib/custom-form";

interface FormTemplateItem {
  id: string;
  name: string;
  description: string | null;
  schema: CustomFormSchema;
  updatedAt: string;
  usedByTeams: Array<{
    id: string;
    code: string;
    name: string;
    color: string;
  }>;
}

export default function FormTemplatesLibraryPage() {
  const toast = useToast();
  const [templates, setTemplates] = useState<FormTemplateItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [duplicatingId, setDuplicatingId] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<FormTemplateItem | null>(
    null
  );
  const [deleting, setDeleting] = useState(false);

  async function loadTemplates() {
    setLoading(true);
    try {
      const res = await fetch("/api/admin/form-templates");
      if (res.ok) {
        const data = await res.json();
        setTemplates(data.templates || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadTemplates();
  }, []);

  async function handleDuplicate(tpl: FormTemplateItem) {
    setDuplicatingId(tpl.id);
    setError("");
    try {
      const res = await fetch("/api/admin/form-templates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: `${tpl.name} (Salinan)`,
          description: tpl.description,
          schema: tpl.schema,
        }),
      });
      if (res.ok) {
        const msg = `Template "${tpl.name}" berhasil diduplikat.`;
        setNotice(msg);
        toast.success("Template diduplikat!", msg);
        await loadTemplates();
      } else {
        const d = await res.json();
        const msg = d.error || "Gagal menduplikat template";
        setError(msg);
        toast.error("Gagal menduplikat template", msg);
      }
    } finally {
      setDuplicatingId(null);
    }
  }

  async function executeDelete() {
    if (!confirmDelete) return;
    setDeleting(true);
    try {
      const res = await fetch(`/api/admin/form-templates/${confirmDelete.id}`, {
        method: "DELETE",
      });
      if (res.ok) {
        const msg = `Template "${confirmDelete.name}" dihapus.`;
        setNotice(msg);
        toast.success("Template dihapus", msg);
        setTemplates((prev) => prev.filter((x) => x.id !== confirmDelete.id));
      }
    } finally {
      setDeleting(false);
      setConfirmDelete(null);
    }
  }

  return (
    <div className="space-y-6">
      <ConfirmDialog
        open={Boolean(confirmDelete)}
        title={`Hapus Template "${confirmDelete?.name}"?`}
        description={
          confirmDelete && confirmDelete.usedByTeams.length > 0
            ? `Template ini sedang dipakai oleh ${confirmDelete.usedByTeams.length} tim (${confirmDelete.usedByTeams.map((t) => t.code).join(", ")}). Jika dihapus, tim tersebut akan dikembalikan ke mode Form Standar. LHP yang sudah tersimpan tetap aman.`
            : "Template form ini akan dihapus permanen. LHP yang sudah pernah dibuat tetap aman."
        }
        confirmLabel="Ya, Hapus Template"
        variant="danger"
        loading={deleting}
        onConfirm={executeDelete}
        onCancel={() => setConfirmDelete(null)}
      />

      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <Link
            href="/admin"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Panel Admin
          </Link>
          <h1 className="text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-sky-700" />
            Perpustakaan Template Form
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Buat berbagai layout kuesioner &amp; auto-LHP di sini, lalu pilih
            template-nya pada masing-masing Tim / Kegiatan di Panel Admin.
          </p>
        </div>

        <Link
          href="/admin/forms/new"
          className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-bold shadow-sm shrink-0"
        >
          <FilePlus2 className="w-4 h-4" />
          Buat Template Baru
        </Link>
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
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat template...
        </div>
      ) : templates.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center space-y-3">
          <Sparkles className="w-10 h-10 text-slate-300 mx-auto" />
          <h3 className="font-bold text-slate-800">
            Belum ada template form kustom
          </h3>
          <p className="text-sm text-slate-500 max-w-md mx-auto">
            Buat template form pengawasan untuk kegiatan selain SPKRT (misalnya
            Susenas, Sakernas, Ubinan, atau SE2026) agar pegawai tinggal mengisi
            kuesioner dan LHP langsung terbentuk otomatis.
          </p>
          <Link
            href="/admin/forms/new"
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat Template Pertama
          </Link>
        </div>
      ) : (
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {templates.map((tpl) => (
            <div
              key={tpl.id}
              className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs hover:border-sky-300 transition flex flex-col justify-between gap-4"
            >
              <div className="space-y-2">
                <div className="flex items-start justify-between gap-2">
                  <h3 className="font-bold text-slate-900 text-base leading-snug">
                    {tpl.name}
                  </h3>
                  <span className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 text-[11px] font-bold shrink-0">
                    {tpl.schema?.fields?.length || 0} item
                  </span>
                </div>
                {tpl.description && (
                  <p className="text-xs text-slate-500 line-clamp-2">
                    {tpl.description}
                  </p>
                )}

                <div className="pt-1">
                  <div className="text-[11px] font-semibold text-slate-400 mb-1">
                    Dipakai oleh Kegiatan:
                  </div>
                  {tpl.usedByTeams.length === 0 ? (
                    <span className="text-[11px] text-slate-400 italic">
                      Belum dipasang ke tim mana pun
                    </span>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {tpl.usedByTeams.map((t) => (
                        <span
                          key={t.id}
                          className="px-2 py-0.5 rounded-full text-[10px] font-bold text-white"
                          style={{ backgroundColor: t.color || "#0284c7" }}
                        >
                          {t.code}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                <div className="text-[11px] text-slate-400 pt-1">
                  Diperbarui: {formatIndonesianDateTime(tpl.updatedAt)}
                </div>
              </div>

              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
                <Link
                  href={`/admin/forms/${tpl.id}`}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit Form
                </Link>
                <button
                  type="button"
                  disabled={duplicatingId === tpl.id}
                  onClick={() => handleDuplicate(tpl)}
                  className="p-2 rounded-xl border border-slate-200 text-slate-600 hover:bg-sky-50 hover:text-sky-700 hover:border-sky-200 cursor-pointer"
                  title="Duplikat Template"
                >
                  {duplicatingId === tpl.id ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Copy className="w-4 h-4" />
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(tpl)}
                  className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:bg-red-50 hover:text-red-600 hover:border-red-200 cursor-pointer"
                  title="Hapus Template"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
