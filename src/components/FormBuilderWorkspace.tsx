"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Copy,
  Eye,
  FileText,
  GitBranch,
  ListChecks,
  Loader2,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import {
  buildSampleValuesForPreview,
  createStarterCustomFormSchema,
  getAvailableTemplateVariables,
  renderCustomTemplate,
  slugifyFieldKey,
  type CustomFieldType,
  type CustomFormField,
  type CustomFormSchema,
  type CustomFormValues,
} from "@/lib/custom-form";
import { CustomFormSection } from "@/components/CustomFormSection";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { useToast } from "@/components/ToastProvider";

const FIELD_TYPE_LABELS: Record<CustomFieldType, string> = {
  WILAYAH_GARUT: "Wilayah Garut (Kec/Desa/SLS)",
  TEXT: "Teks Singkat",
  TEXTAREA: "Paragraf / Catatan",
  RADIO: "Pilihan Tunggal (Radio)",
  CHECKBOX: "Centang Banyak (Checkbox)",
  NUMBER: "Angka",
};

interface FormBuilderWorkspaceProps {
  templateId?: string;
  initialName?: string;
  initialDescription?: string;
  initialSchema?: CustomFormSchema | null;
  usedByTeams?: Array<{ id: string; code: string; name: string }>;
}

export function FormBuilderWorkspace({
  templateId,
  initialName = "",
  initialDescription = "",
  initialSchema = null,
  usedByTeams = [],
}: FormBuilderWorkspaceProps) {
  const router = useRouter();
  const toast = useToast();
  const isEditing = Boolean(templateId);

  const [initialSnapshotState] = useState(() => {
    const initSchema =
      initialSchema && Array.isArray(initialSchema.fields)
        ? initialSchema
        : createStarterCustomFormSchema("Kegiatan Lapangan");
    return {
      schema: initSchema,
      snapshot: JSON.stringify({
        name: initialName,
        description: initialDescription,
        schema: initSchema,
      }),
    };
  });

  const [name, setName] = useState(initialName);
  const [description, setDescription] = useState(initialDescription);
  const [schema, setSchema] = useState<CustomFormSchema>(
    initialSnapshotState.schema
  );
  const [savedSnapshot, setSavedSnapshot] = useState(
    initialSnapshotState.snapshot
  );

  const [pendingLeaveAction, setPendingLeaveAction] = useState<
    | { type: "href"; href: string; isExternal: boolean }
    | { type: "back" }
    | null
  >(null);

  const dirtyRef = useRef(false);
  const bypassGuardRef = useRef(false);
  const guardPushedRef = useRef(false);

  const currentSnapshot = useMemo(
    () => JSON.stringify({ name, description, schema }),
    [name, description, schema]
  );
  const hasUnsavedChanges = currentSnapshot !== savedSnapshot;

  useEffect(() => {
    dirtyRef.current = hasUnsavedChanges;
    if (
      hasUnsavedChanges &&
      !guardPushedRef.current &&
      !bypassGuardRef.current
    ) {
      window.history.pushState(
        { __formBuilderGuard: true },
        "",
        window.location.href
      );
      guardPushedRef.current = true;
    }
  }, [hasUnsavedChanges]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (!dirtyRef.current || bypassGuardRef.current) return;
      e.preventDefault();
      e.returnValue = "";
    };

    const handleDocumentClick = (e: MouseEvent) => {
      if (!dirtyRef.current || bypassGuardRef.current) return;
      if (
        e.defaultPrevented ||
        e.button !== 0 ||
        e.metaKey ||
        e.ctrlKey ||
        e.shiftKey ||
        e.altKey
      ) {
        return;
      }

      const target = e.target as HTMLElement | null;
      const anchor = target?.closest("a[href]") as HTMLAnchorElement | null;
      if (!anchor) return;
      if (anchor.target && anchor.target !== "_self") return;
      if (anchor.hasAttribute("download")) return;

      const rawHref = anchor.getAttribute("href");
      if (
        !rawHref ||
        rawHref.startsWith("#") ||
        rawHref.startsWith("mailto:") ||
        rawHref.startsWith("tel:")
      ) {
        return;
      }

      const nextUrl = new URL(anchor.href, window.location.href);
      const currUrl = new URL(window.location.href);
      if (
        nextUrl.origin === currUrl.origin &&
        nextUrl.pathname === currUrl.pathname &&
        nextUrl.search === currUrl.search
      ) {
        return;
      }

      e.preventDefault();
      e.stopPropagation();
      setPendingLeaveAction({
        type: "href",
        href:
          nextUrl.origin === currUrl.origin
            ? `${nextUrl.pathname}${nextUrl.search}${nextUrl.hash}`
            : nextUrl.href,
        isExternal: nextUrl.origin !== currUrl.origin,
      });
    };

    const handlePopState = () => {
      if (bypassGuardRef.current) return;
      if (dirtyRef.current) {
        window.history.pushState(
          { __formBuilderGuard: true },
          "",
          window.location.href
        );
        guardPushedRef.current = true;
        setPendingLeaveAction({ type: "back" });
      } else if (guardPushedRef.current) {
        guardPushedRef.current = false;
        window.history.back();
      }
    };

    window.addEventListener("beforeunload", handleBeforeUnload);
    document.addEventListener("click", handleDocumentClick, true);
    window.addEventListener("popstate", handlePopState);

    return () => {
      window.removeEventListener("beforeunload", handleBeforeUnload);
      document.removeEventListener("click", handleDocumentClick, true);
      window.removeEventListener("popstate", handlePopState);
    };
  }, []);

  function handleConfirmLeave() {
    const action = pendingLeaveAction;
    setPendingLeaveAction(null);
    bypassGuardRef.current = true;
    dirtyRef.current = false;
    if (!action) return;

    if (action.type === "back") {
      guardPushedRef.current = false;
      window.history.go(-2);
    } else if (action.isExternal) {
      window.location.href = action.href;
    } else {
      router.push(action.href);
    }
  }

  const [activeTab, setActiveTab] = useState<"fields" | "template">("fields");
  const [previewMode, setPreviewMode] = useState<"lhp" | "interactive">("lhp");
  const [previewValues, setPreviewValues] = useState<CustomFormValues>({});
  const [activeTarget, setActiveTarget] = useState<
    "destinationTemplate" | "perihalTemplate" | "narrativeTemplate"
  >("narrativeTemplate");

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const destRef = useRef<HTMLInputElement | null>(null);
  const perihalRef = useRef<HTMLInputElement | null>(null);
  const narrativeRef = useRef<HTMLTextAreaElement | null>(null);

  const variables = useMemo(
    () => getAvailableTemplateVariables(schema.fields),
    [schema.fields]
  );

  const lhpPreview = useMemo(() => {
    const hasInteractiveInput = Object.keys(previewValues).length > 0;
    const vals = hasInteractiveInput
      ? previewValues
      : buildSampleValuesForPreview(schema);
    return {
      destination: renderCustomTemplate(
        schema.destinationTemplate,
        schema,
        vals,
        !hasInteractiveInput
      ),
      perihal: renderCustomTemplate(
        schema.perihalTemplate,
        schema,
        vals,
        !hasInteractiveInput
      ),
      narrative: renderCustomTemplate(
        schema.narrativeTemplate,
        schema,
        vals,
        !hasInteractiveInput
      ),
    };
  }, [schema, previewValues]);

  function uniqueKey(base: string, excludeId?: string): string {
    const used = new Set(
      schema.fields.filter((f) => f.id !== excludeId).map((f) => f.key)
    );
    let candidate = slugifyFieldKey(base);
    let n = 2;
    while (used.has(candidate)) {
      candidate = `${slugifyFieldKey(base)}_${n++}`;
    }
    return candidate;
  }

  function addField(type: CustomFieldType) {
    const id = `f_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const defaultLabel =
      type === "WILAYAH_GARUT"
        ? "Wilayah Tugas (Kabupaten Garut)"
        : type === "RADIO"
          ? "Pertanyaan Pilihan"
          : type === "CHECKBOX"
            ? "Pertanyaan Centang"
            : type === "TEXTAREA"
              ? "Catatan / Kesimpulan"
              : type === "NUMBER"
                ? "Jumlah"
                : "Pertanyaan Baru";

    const newField: CustomFormField = {
      id,
      key: uniqueKey(type === "WILAYAH_GARUT" ? "wilayah" : defaultLabel),
      label: defaultLabel,
      type,
      required: false,
      placeholder:
        type === "TEXT" || type === "TEXTAREA" || type === "NUMBER"
          ? "Boleh dikosongkan"
          : undefined,
      options:
        type === "RADIO" || type === "CHECKBOX"
          ? [
              { value: "Opsi 1", label: "Opsi 1" },
              { value: "Opsi 2", label: "Opsi 2" },
            ]
          : undefined,
      showIf: null,
    };

    setSchema((prev) => ({
      ...prev,
      fields: [...prev.fields, newField],
    }));
  }

  function updateField(id: string, partial: Partial<CustomFormField>) {
    setSchema((prev) => ({
      ...prev,
      fields: prev.fields.map((f) => (f.id === id ? { ...f, ...partial } : f)),
    }));
  }

  function moveField(index: number, dir: -1 | 1) {
    const target = index + dir;
    if (target < 0 || target >= schema.fields.length) return;
    setSchema((prev) => {
      const next = [...prev.fields];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, fields: next };
    });
  }

  function removeField(id: string) {
    setSchema((prev) => ({
      ...prev,
      fields: prev.fields.filter((f) => f.id !== id),
    }));
  }

  function insertVariableToken(token: string) {
    const snippet = `{{${token}}}`;
    const el =
      activeTarget === "destinationTemplate"
        ? destRef.current
        : activeTarget === "perihalTemplate"
          ? perihalRef.current
          : narrativeRef.current;

    const currentText = schema[activeTarget] || "";

    if (el && typeof el.selectionStart === "number") {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      const updated =
        currentText.slice(0, start) + snippet + currentText.slice(end);
      setSchema((prev) => ({ ...prev, [activeTarget]: updated }));
      requestAnimationFrame(() => {
        el.focus();
        el.setSelectionRange(start + snippet.length, start + snippet.length);
      });
    } else {
      setSchema((prev) => ({
        ...prev,
        [activeTarget]: currentText + snippet,
      }));
    }
  }

  async function handleSave() {
    setError("");
    setNotice("");

    if (!name.trim() || name.trim().length < 2) {
      const msg = "Nama Template wajib diisi (minimal 2 karakter).";
      setError(msg);
      toast.error("Validasi form", msg);
      return;
    }
    if (schema.fields.length === 0) {
      const msg = "Tambahkan minimal 1 pertanyaan terlebih dahulu.";
      setError(msg);
      toast.error("Validasi form", msg);
      return;
    }

    setSaving(true);
    try {
      const url = isEditing
        ? `/api/admin/form-templates/${templateId}`
        : "/api/admin/form-templates";
      const method = isEditing ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: name.trim(),
          description: description.trim() || null,
          schema,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal menyimpan template form";
        setError(msg);
        toast.error("Gagal menyimpan template", msg);
        return;
      }

      setSavedSnapshot(JSON.stringify({ name, description, schema }));
      dirtyRef.current = false;

      if (!isEditing && data.template?.id) {
        bypassGuardRef.current = true;
        toast.success(
          "Template form berhasil dibuat!",
          `"${name.trim()}" siap dipilih pada menu Tim & Kegiatan.`
        );
        router.push(`/admin/forms/${data.template.id}`);
        router.refresh();
      } else {
        setNotice("Template form berhasil disimpan!");
        toast.success(
          "Template form disimpan!",
          `Perubahan pada "${name.trim()}" sudah aktif.`
        );
        router.refresh();
      }
    } finally {
      setSaving(false);
    }
  }

  const radioFields = schema.fields.filter(
    (f) => f.type === "RADIO" && f.options && f.options.length > 0
  );

  return (
    <div className="space-y-5">
      {/* Top Action Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs">
        <div>
          <Link
            href="/admin/forms"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali ke Perpustakaan Template Form
          </Link>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-700" />
            {isEditing ? "Edit Template Form" : "Buat Template Form Baru"}
          </h1>
          {usedByTeams.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5 mt-1.5 text-xs text-slate-500">
              <span>Dipakai oleh tim:</span>
              {usedByTeams.map((t) => (
                <span
                  key={t.id}
                  className="px-2 py-0.5 rounded-full bg-sky-50 border border-sky-200 text-sky-800 font-semibold text-[11px]"
                >
                  {t.code}
                </span>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start sm:self-center">
          {hasUnsavedChanges && (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-50 border border-amber-200 text-amber-800 text-[11px] font-semibold">
              <span className="w-1.5 h-1.5 rounded-full bg-amber-500 animate-pulse" />
              Belum disimpan
            </span>
          )}
          <button
            type="button"
            onClick={() => {
              setSchema(
                createStarterCustomFormSchema(name.trim() || "Kegiatan")
              );
              setPreviewValues({});
            }}
            className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-semibold text-slate-700 cursor-pointer"
          >
            Muat Contoh Bawaan
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-bold shadow-sm cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            {saving ? "Menyimpan..." : "Simpan Template"}
          </button>
        </div>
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

      {/* Main 2-Column Split Workspace */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* LEFT COLUMN (7/12): AUTHORING WORKSPACE */}
        <div className="lg:col-span-7 space-y-4">
          {/* Template Metadata */}
          <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-3">
            <div className="grid sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Nama Template Form *
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Form Pengawasan Survei Rumah Tangga"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm font-semibold focus:ring-2 focus:ring-sky-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Deskripsi Singkat{" "}
                  <span className="font-normal text-slate-400">(Opsional)</span>
                </label>
                <input
                  type="text"
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Misal: Untuk kegiatan Susenas & Sakernas"
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Judul Dokumen Form (Tampil saat unduh Form + LHP)
              </label>
              <input
                type="text"
                value={schema.formTitle}
                onChange={(e) =>
                  setSchema({ ...schema, formTitle: e.target.value })
                }
                placeholder="FORM PENGAWASAN LAPANGAN ..."
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
              />
            </div>
          </div>

          {/* Stepper Tabs */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setActiveTab("fields")}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "fields"
                  ? "bg-slate-900 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <ListChecks className="w-4 h-4" />
              1. Daftar Pertanyaan ({schema.fields.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("template")}
              className={`inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                activeTab === "template"
                  ? "bg-sky-700 text-white shadow-xs"
                  : "bg-white border border-slate-200 text-slate-700 hover:bg-slate-50"
              }`}
            >
              <FileText className="w-4 h-4" />
              2. Template Narasi Auto-LHP
            </button>
          </div>

          {/* TAB 1: SUSUN PERTANYAAN */}
          {activeTab === "fields" && (
            <div className="space-y-4">
              {/* Quick Add Bar */}
              <div className="bg-sky-50/80 rounded-2xl border border-sky-200 p-4 space-y-2.5">
                <div className="text-xs font-bold text-sky-900">
                  + Tambah Pertanyaan ke Form:
                </div>
                <div className="flex flex-wrap gap-2">
                  {(
                    [
                      ["WILAYAH_GARUT", "Wilayah Garut (Kec/Desa/SLS)"],
                      ["TEXT", "Teks Singkat"],
                      ["TEXTAREA", "Paragraf / Catatan"],
                      ["RADIO", "Pilihan Tunggal (Radio)"],
                      ["CHECKBOX", "Centang Banyak"],
                      ["NUMBER", "Angka"],
                    ] as Array<[CustomFieldType, string]>
                  ).map(([t, label]) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => addField(t)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-white border border-sky-200 hover:bg-sky-100 text-xs font-semibold text-sky-900 cursor-pointer shadow-2xs transition"
                    >
                      {t === "WILAYAH_GARUT" ? (
                        <MapPin className="w-3.5 h-3.5 text-sky-600" />
                      ) : (
                        <Plus className="w-3.5 h-3.5 text-sky-600" />
                      )}
                      {label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Field Cards */}
              <div className="space-y-3">
                {schema.fields.map((field, idx) => (
                  <div
                    key={field.id}
                    className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <span className="w-6 h-6 rounded-full bg-slate-900 text-white text-xs font-bold flex items-center justify-center">
                          {idx + 1}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-sky-50 border border-sky-200 text-[11px] font-bold text-sky-800">
                          {FIELD_TYPE_LABELS[field.type]}
                        </span>
                        {field.type !== "WILAYAH_GARUT" && (
                          <code className="text-[11px] bg-slate-100 text-slate-600 px-2 py-0.5 rounded">
                            {"{{"}
                            {field.key}
                            {"}}"}
                          </code>
                        )}
                      </div>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => moveField(idx, -1)}
                          disabled={idx === 0}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Geser naik"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveField(idx, 1)}
                          disabled={idx === schema.fields.length - 1}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-500 hover:bg-slate-100 disabled:opacity-30 cursor-pointer"
                          title="Geser turun"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => removeField(field.id)}
                          className="p-1.5 rounded-lg border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                          title="Hapus pertanyaan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="grid sm:grid-cols-3 gap-3">
                      <div className="sm:col-span-2">
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Label Pertanyaan
                        </label>
                        <input
                          type="text"
                          value={field.label}
                          onChange={(e) => {
                            const nextLabel = e.target.value;
                            updateField(field.id, {
                              label: nextLabel,
                              ...(field.type !== "WILAYAH_GARUT"
                                ? { key: uniqueKey(nextLabel, field.id) }
                                : {}),
                            });
                          }}
                          className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-medium"
                        />
                      </div>

                      <div className="flex items-end pb-1.5">
                        <label className="inline-flex items-center gap-2 text-xs font-semibold text-slate-700 cursor-pointer">
                          <input
                            type="checkbox"
                            checked={field.required}
                            onChange={(e) =>
                              updateField(field.id, {
                                required: e.target.checked,
                              })
                            }
                            className="w-4 h-4 rounded border-slate-300 text-sky-700"
                          />
                          Wajib diisi (*)
                        </label>
                      </div>
                    </div>

                    {(field.type === "TEXT" ||
                      field.type === "TEXTAREA" ||
                      field.type === "NUMBER") && (
                      <div>
                        <label className="block text-[11px] font-semibold text-slate-500 mb-1">
                          Teks Petunjuk (Placeholder)
                        </label>
                        <input
                          type="text"
                          value={field.placeholder || ""}
                          onChange={(e) =>
                            updateField(field.id, {
                              placeholder: e.target.value,
                            })
                          }
                          placeholder={
                            field.required
                              ? "Contoh isian..."
                              : "Boleh dikosongkan"
                          }
                          className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs"
                        />
                      </div>
                    )}

                    {field.type === "WILAYAH_GARUT" && (
                      <div className="text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
                        Otomatis menyediakan dropdown berjenjang{" "}
                        <strong>Kecamatan → Desa → SLS</strong> Kabupaten Garut
                        dan variabel{" "}
                        <code>{"{{kecamatan}}"}</code>,{" "}
                        <code>{"{{desa}}"}</code>, <code>{"{{sls}}"}</code>,{" "}
                        <code>{"{{alamat_wilayah}}"}</code>.
                      </div>
                    )}

                    {(field.type === "RADIO" || field.type === "CHECKBOX") && (
                      <div className="space-y-2 pt-1">
                        <div className="text-[11px] font-semibold text-slate-500">
                          Daftar Pilihan Jawaban:
                        </div>
                        {(field.options || []).map((opt, oi) => (
                          <div
                            key={oi}
                            className="flex flex-wrap items-center gap-2"
                          >
                            <input
                              type="text"
                              value={opt.label}
                              onChange={(e) => {
                                const nextOpts = [...(field.options || [])];
                                nextOpts[oi] = {
                                  ...nextOpts[oi],
                                  label: e.target.value,
                                  value: e.target.value,
                                };
                                updateField(field.id, { options: nextOpts });
                              }}
                              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                            />
                            {field.type === "RADIO" && (
                              <label className="inline-flex items-center gap-1 text-[11px] text-slate-600 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={Boolean(opt.hasReasonInput)}
                                  onChange={(e) => {
                                    const nextOpts = [...(field.options || [])];
                                    nextOpts[oi] = {
                                      ...nextOpts[oi],
                                      hasReasonInput: e.target.checked,
                                    };
                                    updateField(field.id, {
                                      options: nextOpts,
                                    });
                                  }}
                                />
                                + isian alasan (&quot;karena...&quot;)
                              </label>
                            )}
                            <button
                              type="button"
                              onClick={() => {
                                const nextOpts = (field.options || []).filter(
                                  (_, k) => k !== oi
                                );
                                updateField(field.id, { options: nextOpts });
                              }}
                              className="p-1 text-slate-400 hover:text-red-600 cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ))}
                        <button
                          type="button"
                          onClick={() =>
                            updateField(field.id, {
                              options: [
                                ...(field.options || []),
                                {
                                  value: `Opsi ${(field.options?.length || 0) + 1}`,
                                  label: `Opsi ${(field.options?.length || 0) + 1}`,
                                },
                              ],
                            })
                          }
                          className="inline-flex items-center gap-1 text-xs font-semibold text-sky-700 hover:underline cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" /> Tambah Pilihan
                        </button>
                      </div>
                    )}

                    {/* Skip Logic */}
                    {radioFields.some((rf) => rf.id !== field.id) && (
                      <div className="pt-2 border-t border-slate-100 flex flex-wrap items-center gap-2 text-[11px] text-slate-600">
                        <GitBranch className="w-3.5 h-3.5 text-slate-400" />
                        <span>Tampilkan hanya jika:</span>
                        <select
                          value={field.showIf?.fieldKey || ""}
                          onChange={(e) => {
                            const fk = e.target.value;
                            if (!fk) {
                              updateField(field.id, { showIf: null });
                            } else {
                              const parent = radioFields.find(
                                (rf) => rf.key === fk
                              );
                              updateField(field.id, {
                                showIf: {
                                  fieldKey: fk,
                                  equalsValue:
                                    parent?.options?.[0]?.value || "",
                                },
                              });
                            }
                          }}
                          className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px]"
                        >
                          <option value="">Selalu tampil</option>
                          {radioFields
                            .filter((rf) => rf.id !== field.id)
                            .map((rf) => (
                              <option key={rf.id} value={rf.key}>
                                {rf.label}
                              </option>
                            ))}
                        </select>

                        {field.showIf?.fieldKey && (
                          <>
                            <span>=</span>
                            <select
                              value={field.showIf.equalsValue}
                              onChange={(e) =>
                                updateField(field.id, {
                                  showIf: {
                                    fieldKey: field.showIf!.fieldKey,
                                    equalsValue: e.target.value,
                                  },
                                })
                              }
                              className="rounded-lg border border-slate-200 bg-slate-50 px-2 py-1 text-[11px] max-w-[240px]"
                            >
                              {(
                                radioFields.find(
                                  (rf) => rf.key === field.showIf?.fieldKey
                                )?.options || []
                              ).map((o, k) => (
                                <option key={k} value={o.value}>
                                  {o.label}
                                </option>
                              ))}
                            </select>
                          </>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* TAB 2: TEMPLATE NARASI AUTO-LHP */}
          {activeTab === "template" && (
            <div className="space-y-4">
              <div className="bg-sky-50 border border-sky-200 rounded-2xl p-4 space-y-2">
                <div className="text-xs font-bold text-sky-900">
                  Klik Variabel untuk Menyisipkan ke Kotak Aktif:
                </div>
                <p className="text-[11px] text-sky-800/80">
                  Klik kotak <strong>Tujuan</strong>, <strong>Perihal</strong>,
                  atau <strong>Narasi LHP</strong> di bawah, lalu klik chip
                  variabel untuk menyisipkan otomatis di posisi kursor.
                </p>
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {variables.map((v) => (
                    <button
                      key={v.token}
                      type="button"
                      onClick={() => insertVariableToken(v.token)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-sky-300 hover:bg-sky-700 hover:text-white text-sky-900 text-[11px] font-semibold transition cursor-pointer shadow-2xs"
                    >
                      <Copy className="w-3 h-3" />+ {v.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs space-y-4">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Template Tujuan LHP
                  </label>
                  <input
                    ref={destRef}
                    type="text"
                    onFocus={() => setActiveTarget("destinationTemplate")}
                    value={schema.destinationTemplate}
                    onChange={(e) =>
                      setSchema({
                        ...schema,
                        destinationTemplate: e.target.value,
                      })
                    }
                    placeholder="Contoh: Kecamatan {{kecamatan}}"
                    className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${
                      activeTarget === "destinationTemplate"
                        ? "border-sky-600 ring-2 ring-sky-200"
                        : "border-slate-300"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Template Perihal LHP
                  </label>
                  <input
                    ref={perihalRef}
                    type="text"
                    onFocus={() => setActiveTarget("perihalTemplate")}
                    value={schema.perihalTemplate}
                    onChange={(e) =>
                      setSchema({
                        ...schema,
                        perihalTemplate: e.target.value,
                      })
                    }
                    placeholder="Contoh: Melaksanakan Perjalanan Dinas..."
                    className={`w-full rounded-xl border px-3.5 py-2 text-sm focus:outline-none ${
                      activeTarget === "perihalTemplate"
                        ? "border-sky-600 ring-2 ring-sky-200"
                        : "border-slate-300"
                    }`}
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Template Narasi Laporan Kegiatan (Gunakan &quot;- &quot;
                    tiap baris)
                  </label>
                  <textarea
                    ref={narrativeRef}
                    rows={10}
                    onFocus={() => setActiveTarget("narrativeTemplate")}
                    value={schema.narrativeTemplate}
                    onChange={(e) =>
                      setSchema({
                        ...schema,
                        narrativeTemplate: e.target.value,
                      })
                    }
                    placeholder="- Mengunjungi petugas atas nama {{nama_petugas}}..."
                    className={`w-full rounded-xl border px-3.5 py-2.5 text-xs font-mono leading-relaxed focus:outline-none ${
                      activeTarget === "narrativeTemplate"
                        ? "border-sky-600 ring-2 ring-sky-200"
                        : "border-slate-300"
                    }`}
                  />
                  <p className="text-[11px] text-slate-500 mt-1.5">
                    Tip: Jika sebuah baris hanya berisi variabel opsional yang
                    dikosongkan pegawai (atau kena skip logic), baris tersebut
                    otomatis dilewati agar hasil LHP selalu rapi.
                  </p>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* RIGHT COLUMN (5/12): STICKY LIVE PREVIEW */}
        <div className="lg:col-span-5 lg:sticky lg:top-6 space-y-3">
          <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs space-y-4">
            <div className="flex items-center justify-between gap-2 border-b border-slate-100 pb-3">
              <div className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-sky-700" />
                Live Preview
              </div>
              <div className="inline-flex bg-slate-100 p-0.5 rounded-lg text-[11px] font-bold">
                <button
                  type="button"
                  onClick={() => setPreviewMode("lhp")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    previewMode === "lhp"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Hasil LHP
                </button>
                <button
                  type="button"
                  onClick={() => setPreviewMode("interactive")}
                  className={`px-2.5 py-1 rounded-md cursor-pointer transition ${
                    previewMode === "interactive"
                      ? "bg-white text-slate-900 shadow-2xs"
                      : "text-slate-500"
                  }`}
                >
                  Simulasi Form
                </button>
              </div>
            </div>

            {previewMode === "lhp" ? (
              <div className="space-y-2.5">
                <div className="font-serif border border-slate-400 text-xs bg-white">
                  <div className="text-center font-bold text-sm py-2 border-b border-slate-400">
                    LAPORAN PERJALANAN DINAS
                  </div>
                  <div className="grid grid-cols-3 border-b border-slate-400 px-3 py-1.5">
                    <span className="font-semibold">Tujuan</span>
                    <span className="col-span-2">
                      : {lhpPreview.destination || "-"}
                    </span>
                  </div>
                  <div className="grid grid-cols-3 border-b border-slate-400 px-3 py-1.5">
                    <span className="font-semibold">Perihal</span>
                    <span className="col-span-2">
                      : {lhpPreview.perihal || "-"}
                    </span>
                  </div>
                  <div className="text-center font-bold py-1.5 border-b border-slate-400 bg-slate-50">
                    Laporan Kegiatan
                  </div>
                  <div className="p-3 whitespace-pre-line leading-relaxed text-slate-800 min-h-[200px]">
                    {lhpPreview.narrative || "(Belum ada template narasi)"}
                  </div>
                </div>
                {Object.keys(previewValues).length > 0 && (
                  <button
                    type="button"
                    onClick={() => setPreviewValues({})}
                    className="text-[11px] font-semibold text-sky-700 hover:underline cursor-pointer"
                  >
                    Reset isian simulasi ke data contoh
                  </button>
                )}
              </div>
            ) : (
              <div className="max-h-[68vh] overflow-y-auto pr-1">
                <CustomFormSection
                  schema={schema}
                  values={previewValues}
                  onChange={setPreviewValues}
                  narrativeEditedManually={false}
                  onResetNarrativeToAuto={() => {}}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      <ConfirmDialog
        open={Boolean(pendingLeaveAction)}
        variant="warning"
        title="Keluar dari Form Builder?"
        description="Perubahan layout form yang belum disimpan akan hilang jika Anda berpindah halaman sekarang. Yakin ingin keluar tanpa menyimpan?"
        confirmLabel="Ya, Keluar Tanpa Simpan"
        cancelLabel="Tetap di Editor"
        onConfirm={handleConfirmLeave}
        onCancel={() => setPendingLeaveAction(null)}
      />
    </div>
  );
}
