"use client";

import { useEffect, useState } from "react";
import { ClipboardList, MapPin, RotateCcw, Sparkles } from "lucide-react";
import {
  isCustomFieldVisible,
  type CustomFormField,
  type CustomFormSchema,
  type CustomFormValues,
  type WilayahGarutAnswer,
} from "@/lib/custom-form";

interface WilayahOption {
  code: string;
  name: string;
}

function WilayahFieldInput({
  value,
  onChange,
  readOnly,
}: {
  value: Partial<WilayahGarutAnswer>;
  onChange: (next: WilayahGarutAnswer) => void;
  readOnly?: boolean;
}) {
  const [kecList, setKecList] = useState<WilayahOption[]>([]);
  const [desaList, setDesaList] = useState<WilayahOption[]>([]);
  const [slsList, setSlsList] = useState<WilayahOption[]>([]);

  useEffect(() => {
    fetch("/api/wilayah/garut")
      .then((r) => r.json())
      .then((d) => setKecList(d.kecamatan || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!value.kecCode) {
      setDesaList([]);
      setSlsList([]);
      return;
    }
    fetch(`/api/wilayah/garut?kdkec=${encodeURIComponent(value.kecCode)}`)
      .then((r) => r.json())
      .then((d) => setDesaList(d.desa || []))
      .catch(() => {});
  }, [value.kecCode]);

  useEffect(() => {
    if (!value.kecCode || !value.desaCode) {
      setSlsList([]);
      return;
    }
    fetch(
      `/api/wilayah/garut?kdkec=${encodeURIComponent(value.kecCode)}&kddesa=${encodeURIComponent(value.desaCode)}`
    )
      .then((r) => r.json())
      .then((d) => setSlsList(d.sls || []))
      .catch(() => {});
  }, [value.kecCode, value.desaCode]);

  const current: WilayahGarutAnswer = {
    kecCode: value.kecCode || "",
    kecName: value.kecName || "",
    desaCode: value.desaCode || "",
    desaName: value.desaName || "",
    slsCode: value.slsCode || "",
    slsName: value.slsName || "",
  };

  return (
    <div className="grid sm:grid-cols-3 gap-2.5 rounded-xl bg-slate-50 border border-slate-200 p-3">
      <div>
        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
          Kecamatan
        </label>
        <select
          value={current.kecCode}
          disabled={readOnly}
          onChange={(e) => {
            const k = kecList.find((x) => x.code === e.target.value);
            onChange({
              kecCode: e.target.value,
              kecName: k?.name || "",
              desaCode: "",
              desaName: "",
              slsCode: "",
              slsName: "",
            });
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
        >
          <option value="">-- Pilih Kecamatan --</option>
          {kecList.map((k) => (
            <option key={k.code} value={k.code}>
              ({k.code}) {k.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
          Desa / Kelurahan
        </label>
        <select
          value={current.desaCode}
          disabled={readOnly || !current.kecCode}
          onChange={(e) => {
            const d = desaList.find((x) => x.code === e.target.value);
            onChange({
              ...current,
              desaCode: e.target.value,
              desaName: d?.name || "",
              slsCode: "",
              slsName: "",
            });
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
        >
          <option value="">
            {current.kecCode ? "-- Pilih Desa --" : "-- Pilih Kec. dulu --"}
          </option>
          {desaList.map((d) => (
            <option key={d.code} value={d.code}>
              ({d.code}) {d.name}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label className="block text-[11px] font-semibold text-slate-600 mb-1">
          SLS / Sub-SLS <span className="font-normal text-slate-400">(Opsional)</span>
        </label>
        <select
          value={current.slsCode}
          disabled={readOnly || !current.desaCode}
          onChange={(e) => {
            const s = slsList.find((x) => x.code === e.target.value);
            onChange({
              ...current,
              slsCode: e.target.value,
              slsName: s?.name || "",
            });
          }}
          className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs disabled:bg-slate-100"
        >
          <option value="">
            {current.desaCode ? "-- Pilih SLS --" : "-- Pilih Desa dulu --"}
          </option>
          {slsList.map((s) => (
            <option key={s.code} value={s.code}>
              [{s.code}] {s.name}
            </option>
          ))}
        </select>
      </div>
    </div>
  );
}

interface CustomFormSectionProps {
  schema: CustomFormSchema;
  values: CustomFormValues;
  onChange: (next: CustomFormValues) => void;
  readOnly?: boolean;
  narrativeEditedManually: boolean;
  onResetNarrativeToAuto: () => void;
}

export function CustomFormSection({
  schema,
  values,
  onChange,
  readOnly = false,
  narrativeEditedManually,
  onResetNarrativeToAuto,
}: CustomFormSectionProps) {
  function setFieldValue(key: string, val: unknown) {
    onChange({ ...values, [key]: val });
  }

  function renderField(field: CustomFormField, index: number) {
    if (!isCustomFieldVisible(field, values)) return null;

    const labelHeader = (
      <label className="block text-xs font-bold text-slate-800 mb-1.5">
        <span className="text-sky-700 mr-1">{index + 1}.</span>
        {field.label}
        {field.required ? (
          <span className="text-rose-600 ml-1">*</span>
        ) : (
          <span className="font-normal text-slate-400 ml-1">(Opsional)</span>
        )}
      </label>
    );

    if (field.type === "WILAYAH_GARUT") {
      return (
        <div key={field.id}>
          <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 mb-1.5">
            <MapPin className="w-3.5 h-3.5 text-sky-700" />
            <span>
              {index + 1}. {field.label}
              {field.required ? (
                <span className="text-rose-600 ml-1">*</span>
              ) : (
                <span className="font-normal text-slate-400 ml-1">
                  (Opsional)
                </span>
              )}
            </span>
          </div>
          <WilayahFieldInput
            value={(values[field.key] as Partial<WilayahGarutAnswer>) || {}}
            onChange={(next) => setFieldValue(field.key, next)}
            readOnly={readOnly}
          />
        </div>
      );
    }

    if (field.type === "TEXT" || field.type === "NUMBER") {
      return (
        <div key={field.id}>
          {labelHeader}
          <input
            type={field.type === "NUMBER" ? "number" : "text"}
            disabled={readOnly}
            value={String(values[field.key] ?? "")}
            onChange={(e) => setFieldValue(field.key, e.target.value)}
            placeholder={
              field.placeholder ||
              (field.required ? "Wajib diisi" : "Boleh dikosongkan")
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>
      );
    }

    if (field.type === "TEXTAREA") {
      return (
        <div key={field.id}>
          {labelHeader}
          <textarea
            rows={3}
            disabled={readOnly}
            value={String(values[field.key] ?? "")}
            onChange={(e) => setFieldValue(field.key, e.target.value)}
            placeholder={
              field.placeholder ||
              (field.required ? "Wajib diisi" : "Boleh dikosongkan")
            }
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>
      );
    }

    if (field.type === "RADIO") {
      const selectedVal = String(values[field.key] ?? "");
      const chosenOpt = field.options?.find((o) => o.value === selectedVal);
      return (
        <div key={field.id} className="space-y-2">
          {labelHeader}
          <div className="grid gap-2">
            {(field.options || []).map((opt, oi) => {
              const active = selectedVal === opt.value;
              return (
                <button
                  key={oi}
                  type="button"
                  disabled={readOnly}
                  onClick={() => setFieldValue(field.key, opt.value)}
                  className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                    active
                      ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <span className="inline-block w-5 font-bold text-sky-700">
                    {oi + 1}.
                  </span>
                  {opt.label}
                </button>
              );
            })}
          </div>
          {chosenOpt?.hasReasonInput && (
            <input
              type="text"
              disabled={readOnly}
              value={String(values[`${field.key}__reason`] ?? "")}
              onChange={(e) =>
                setFieldValue(`${field.key}__reason`, e.target.value)
              }
              placeholder="Tuliskan alasannya di sini..."
              className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3.5 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
            />
          )}
        </div>
      );
    }

    if (field.type === "CHECKBOX") {
      const selectedList = Array.isArray(values[field.key])
        ? (values[field.key] as string[])
        : [];
      return (
        <div key={field.id} className="space-y-2">
          {labelHeader}
          <div className="grid sm:grid-cols-2 gap-2">
            {(field.options || []).map((opt, oi) => {
              const checked = selectedList.includes(opt.value);
              return (
                <label
                  key={oi}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-xl border text-xs cursor-pointer transition ${
                    checked
                      ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold"
                      : "border-slate-200 hover:bg-slate-50 text-slate-700"
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={readOnly}
                    checked={checked}
                    onChange={() => {
                      const next = checked
                        ? selectedList.filter((x) => x !== opt.value)
                        : [...selectedList, opt.value];
                      setFieldValue(field.key, next);
                    }}
                    className="w-4 h-4 rounded border-slate-300 text-sky-700"
                  />
                  <span>{opt.label}</span>
                </label>
              );
            })}
          </div>
        </div>
      );
    }

    return null;
  }

  return (
    <div className="bg-white rounded-2xl border border-indigo-200 shadow-xs overflow-hidden">
      <div className="bg-gradient-to-r from-indigo-50 via-sky-50 to-blue-50 px-5 py-4 border-b border-indigo-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-800">
            <ClipboardList className="w-3.5 h-3.5" />
            {schema.formTitle || "Form Pengawasan Kegiatan"}
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Isi kuesioner di bawah ini — kolom <strong>Tujuan</strong>,{" "}
            <strong>Perihal</strong>, dan <strong>Narasi LHP</strong> akan
            terisi otomatis.
          </p>
        </div>

        <div className="shrink-0">
          {narrativeEditedManually ? (
            <button
              type="button"
              onClick={onResetNarrativeToAuto}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              Sinkronkan Ulang LHP
            </button>
          ) : (
            <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
              <Sparkles className="w-3.5 h-3.5" />
              Auto-LHP Aktif
            </span>
          )}
        </div>
      </div>

      <div className="p-5 sm:p-6 space-y-5">
        {schema.fields.map((field, idx) => renderField(field, idx))}
      </div>
    </div>
  );
}
