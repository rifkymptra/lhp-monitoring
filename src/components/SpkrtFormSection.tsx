"use client";

import { useEffect, useState } from "react";
import {
  CheckCircle2,
  ClipboardList,
  Info,
  MapPin,
  RotateCcw,
  Sparkles,
} from "lucide-react";
import {
  SPKRT_JENIS_PENGAWASAN,
  SPKRT_KOORDINASI_OPTIONS,
  SPKRT_KUNJUNGAN_OPTIONS,
  SPKRT_PENGAMATAN_OPTIONS,
  toTitleCase,
  type Spkrt2027FormData,
} from "@/lib/spkrt-form";

interface WilayahOption {
  code: string;
  name: string;
}

interface SpkrtFormSectionProps {
  value: Spkrt2027FormData;
  onChange: (next: Spkrt2027FormData) => void;
  readOnly?: boolean;
  narrativeEditedManually: boolean;
  onResetNarrativeToAuto: () => void;
}

export function SpkrtFormSection({
  value,
  onChange,
  readOnly = false,
  narrativeEditedManually,
  onResetNarrativeToAuto,
}: SpkrtFormSectionProps) {
  const [step, setStep] = useState<1 | 2>(1);
  const [kecList, setKecList] = useState<WilayahOption[]>([]);
  const [desaList, setDesaList] = useState<WilayahOption[]>([]);
  const [slsList, setSlsList] = useState<WilayahOption[]>([]);
  const [slsSearch, setSlsSearch] = useState("");

  // Load 42 Kecamatan Garut sekali
  useEffect(() => {
    fetch("/api/wilayah/garut")
      .then((r) => r.json())
      .then((d) => setKecList(d.kecamatan || []))
      .catch(() => {});
  }, []);

  // Load Desa saat Kecamatan berubah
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

  // Load SLS saat Kecamatan + Desa berubah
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

  function patch(partial: Partial<Spkrt2027FormData>) {
    onChange({ ...value, ...partial });
  }

  function handleKecChange(kecCode: string) {
    const found = kecList.find((k) => k.code === kecCode);
    patch({
      kecCode,
      kecName: found?.name || "",
      desaCode: "",
      desaName: "",
      slsCode: "",
      slsName: "",
    });
  }

  function handleDesaChange(desaCode: string) {
    const found = desaList.find((d) => d.code === desaCode);
    const desaName = found?.name || "";
    patch({
      desaCode,
      desaName,
      slsCode: "",
      slsName: "",
      alamat: desaName ? `Desa/Kel. ${toTitleCase(desaName)}` : value.alamat,
    });
  }

  function handleSlsSelect(slsCode: string) {
    const found = slsList.find((s) => s.code === slsCode);
    const slsName = found?.name || "";
    const autoAlamat = [
      value.desaName ? `Desa/Kel. ${toTitleCase(value.desaName)}` : "",
      slsName ? toTitleCase(slsName) : "",
    ]
      .filter(Boolean)
      .join(", ");

    patch({
      slsCode,
      slsName,
      alamat: autoAlamat || value.alamat,
    });
  }

  const visited = value.kunjungan === 1 || value.kunjungan === 2;

  const filteredSls = slsSearch.trim()
    ? slsList.filter(
        (s) =>
          s.code.toLowerCase().includes(slsSearch.trim().toLowerCase()) ||
          s.name.toLowerCase().includes(slsSearch.trim().toLowerCase())
      )
    : slsList;

  const step1Done = Boolean(value.kecCode && value.desaCode && value.pplName);
  const step2Done = Boolean(
    value.jenisPengawasan &&
      value.koordinasi &&
      value.kunjungan &&
      value.kesimpulan &&
      (!visited || (value.pencacahan && value.pengisianDokumen))
  );

  return (
    <div className="bg-white rounded-2xl border border-sky-200 shadow-xs overflow-hidden">
      {/* Banner Header */}
      <div className="bg-gradient-to-r from-sky-50 via-blue-50 to-indigo-50 px-5 py-4 border-b border-sky-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-sky-800">
            <ClipboardList className="w-3.5 h-3.5" />
            Form Pengawasan Lapangan SPKRT 2027
          </div>
          <p className="text-xs text-slate-600 mt-0.5">
            Isi kuesioner di bawah ini — kolom <strong>Tujuan</strong>,{" "}
            <strong>Perihal</strong>, dan <strong>Narasi LHP</strong> akan
            terisi otomatis.
          </p>
        </div>

        {/* Stepper Pills */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => setStep(1)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              step === 1
                ? "bg-sky-700 text-white shadow-xs"
                : "bg-white border border-sky-200 text-sky-900 hover:bg-sky-100"
            }`}
          >
            {step1Done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
            1. Wilayah &amp; Sampel
          </button>
          <button
            type="button"
            onClick={() => setStep(2)}
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
              step === 2
                ? "bg-sky-700 text-white shadow-xs"
                : "bg-white border border-sky-200 text-sky-900 hover:bg-sky-100"
            }`}
          >
            {step2Done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-300" />}
            2. Hasil Pengawasan
          </button>
        </div>
      </div>

      {/* STEP 1: IDENTITAS WILAYAH & SAMPEL (P.1 - P.12) */}
      {step === 1 && (
        <div className="p-5 sm:p-6 space-y-5">
          {/* P.1 & P.2 Read-only */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
              <MapPin className="w-3.5 h-3.5 text-sky-700" />
              P.1 Provinsi: ({value.provinsiCode}) {value.provinsiName}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 text-slate-700 font-semibold">
              P.2 Kabupaten: ({value.kabCode}) {value.kabName}
            </span>
          </div>

          {/* Cascading Wilayah Garut: P.3, P.4, P.5 */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.3 Kecamatan *
              </label>
              <select
                value={value.kecCode}
                disabled={readOnly}
                onChange={(e) => handleKecChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
              >
                <option value="">-- Pilih Kecamatan (42 Kec. Garut) --</option>
                {kecList.map((k) => (
                  <option key={k.code} value={k.code}>
                    ({k.code}) {k.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.4 Desa / Kelurahan *
              </label>
              <select
                value={value.desaCode}
                disabled={readOnly || !value.kecCode}
                onChange={(e) => handleDesaChange(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
              >
                <option value="">
                  {value.kecCode
                    ? `-- Pilih Desa/Kelurahan (${desaList.length}) --`
                    : "-- Pilih Kecamatan dulu --"}
                </option>
                {desaList.map((d) => (
                  <option key={d.code} value={d.code}>
                    ({d.code}) {d.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* P.5 SLS */}
          <div className="rounded-xl bg-slate-50 border border-slate-200 p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <label className="text-xs font-bold text-slate-700">
                P.5 Nama &amp; Kode SLS / Sub-SLS / Non-SLS
              </label>
              {slsList.length > 10 && !readOnly && (
                <input
                  type="text"
                  value={slsSearch}
                  onChange={(e) => setSlsSearch(e.target.value)}
                  placeholder="Filter nama/kode SLS..."
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs w-full sm:w-52"
                />
              )}
            </div>

            <select
              value={value.slsCode}
              disabled={readOnly || !value.desaCode}
              onChange={(e) => handleSlsSelect(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
            >
              <option value="">
                {value.desaCode
                  ? `-- Pilih SLS (${filteredSls.length} tersedia) --`
                  : "-- Pilih Desa dulu --"}
              </option>
              {filteredSls.map((s) => (
                <option key={s.code} value={s.code}>
                  [{s.code}] {s.name}
                </option>
              ))}
            </select>

            <div className="grid sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">
                  Kode SLS / Sub-SLS (6 digit)
                </label>
                <input
                  type="text"
                  maxLength={6}
                  disabled={readOnly}
                  value={value.slsCode}
                  onChange={(e) => patch({ slsCode: e.target.value })}
                  placeholder="mis: 000100"
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-mono disabled:bg-slate-100"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-semibold text-slate-500 mb-0.5">
                  Nama SLS / Sub-SLS
                </label>
                <input
                  type="text"
                  disabled={readOnly}
                  value={value.slsName}
                  onChange={(e) => patch({ slsName: e.target.value })}
                  placeholder="RT 001 RW 001 DUSUN ..."
                  className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs disabled:bg-slate-100"
                />
              </div>
            </div>
          </div>

          {/* P.6, P.7, P.10 */}
          <div className="grid sm:grid-cols-4 gap-3">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.6 Nomor Kode Sampel{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                type="text"
                maxLength={10}
                disabled={readOnly}
                value={value.sampleCode}
                onChange={(e) => patch({ sampleCode: e.target.value })}
                placeholder="Boleh dikosongkan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.7a NURT Utama{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.nurtUtama}
                onChange={(e) => patch({ nurtUtama: e.target.value })}
                placeholder="Boleh dikosongkan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.7b NURT Pengganti{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.nurtPengganti}
                onChange={(e) => patch({ nurtPengganti: e.target.value })}
                placeholder="Boleh dikosongkan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.10 Kode Golongan{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.kodeGolongan}
                onChange={(e) => patch({ kodeGolongan: e.target.value })}
                placeholder="Boleh dikosongkan"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* P.8 & P.9 */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.8 Nama Kepala Rumah Tangga{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.respondenName}
                onChange={(e) => patch({ respondenName: e.target.value })}
                placeholder="Nama responden (boleh dikosongkan)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.9 Alamat (Kel/Desa/RW/RT/Lainnya) *
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.alamat}
                onChange={(e) => patch({ alamat: e.target.value })}
                placeholder="Desa/Kel, RT/RW, Dusun..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          {/* P.11 & P.12 (Tanpa Kode/NIP) */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.11 Nama Pencacah Lapangan (PPL / PCL) *
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.pplName}
                onChange={(e) => patch({ pplName: e.target.value })}
                placeholder="Masukkan nama PPL *"
                className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm disabled:bg-slate-100"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                P.12 Nama Pengawas (PML){" "}
                <span className="font-normal text-slate-400">
                  (Otomatis dari profil)
                </span>
              </label>
              <input
                type="text"
                disabled={readOnly}
                value={value.pmlName}
                onChange={(e) => patch({ pmlName: e.target.value })}
                placeholder="Nama Pengawas (PML)"
                className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2.5 text-sm disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex justify-end pt-1">
            <button
              type="button"
              onClick={() => setStep(2)}
              className="px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-bold cursor-pointer"
            >
              Lanjut ke Bagian 2 (Hasil Pengawasan) →
            </button>
          </div>
        </div>
      )}

      {/* STEP 2: KUESIONER PENGAWASAN (P.14 - P.20) */}
      {step === 2 && (
        <div className="p-5 sm:p-6 space-y-6">
          {/* P.14 Jenis Pengawasan */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              P.14 Jenis Pengawasan * (Otomatis mengisi Perihal LHP)
            </label>
            <div className="grid sm:grid-cols-2 gap-2">
              {SPKRT_JENIS_PENGAWASAN.map((opt) => {
                const active = value.jenisPengawasan === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={readOnly}
                    onClick={() => patch({ jenisPengawasan: opt.value })}
                    className={`text-left p-3 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                      active
                        ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="inline-block w-5 font-bold text-sky-700">
                      {opt.value}.
                    </span>
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* P.15 Koordinasi */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              P.15 Koordinasi *
            </label>
            <div className="grid gap-2">
              {SPKRT_KOORDINASI_OPTIONS.map((opt) => {
                const active = value.koordinasi === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={readOnly}
                    onClick={() => patch({ koordinasi: opt.value })}
                    className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                      active
                        ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="inline-block w-5 font-bold text-sky-700">
                      {opt.value}.
                    </span>
                    {opt.formLabel}
                  </button>
                );
              })}
            </div>
            {value.koordinasi === 3 && (
              <input
                type="text"
                disabled={readOnly}
                value={value.koordinasiAlasan}
                onChange={(e) => patch({ koordinasiAlasan: e.target.value })}
                placeholder="Sebutkan alasan PPL tidak berkoordinasi..."
                className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3.5 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
              />
            )}
          </div>

          {/* P.16 Kunjungan */}
          <div className="space-y-2">
            <label className="block text-xs font-bold text-slate-800">
              P.16 Kunjungan *
            </label>
            <div className="grid gap-2">
              {SPKRT_KUNJUNGAN_OPTIONS.map((opt) => {
                const active = value.kunjungan === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    disabled={readOnly}
                    onClick={() => patch({ kunjungan: opt.value })}
                    className={`text-left px-3.5 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                      active
                        ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                        : "border-slate-200 hover:bg-slate-50 text-slate-700"
                    }`}
                  >
                    <span className="inline-block w-5 font-bold text-sky-700">
                      {opt.value}.
                    </span>
                    {opt.formLabel}
                  </button>
                );
              })}
            </div>
            {value.kunjungan === 3 && (
              <div className="space-y-2">
                <input
                  type="text"
                  disabled={readOnly}
                  value={value.kunjunganAlasan}
                  onChange={(e) => patch({ kunjunganAlasan: e.target.value })}
                  placeholder="Sebutkan alasan tidak berhasil melakukan kunjungan..."
                  className="w-full rounded-xl border border-amber-300 bg-amber-50/40 px-3.5 py-2 text-xs focus:ring-2 focus:ring-amber-500 focus:outline-none"
                />
                <div className="flex items-center gap-2 text-xs text-sky-800 bg-sky-50 border border-sky-200 rounded-xl px-3 py-2">
                  <Info className="w-4 h-4 shrink-0" />
                  Karena P.16 = 3 (tidak berhasil kunjungan), pertanyaan P.17
                  dan P.18 otomatis dilewati dan narasi LHP langsung
                  menyesuaikan.
                </div>
              </div>
            )}
          </div>

          {/* Skip Logic: P.17 & P.18 hanya muncul jika P.16 = 1 atau 2 */}
          {visited && (
            <>
              {/* P.17 Pengamatan Pencacahan */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                <label className="block text-xs font-bold text-slate-800">
                  P.17 Pengamatan Pencacahan * (Khusus P.16 = 1 atau 2)
                </label>
                <div className="grid sm:grid-cols-2 gap-2">
                  {SPKRT_PENGAMATAN_OPTIONS.map((opt) => {
                    const active = value.pencacahan === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={readOnly}
                        onClick={() => patch({ pencacahan: opt.value })}
                        className={`text-left px-3 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                          active
                            ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                            : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <span className="inline-block w-4 font-bold text-sky-700">
                          {opt.value}.
                        </span>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Rekomendasi Hasil Pencacahan{" "}
                    <span className="font-normal text-slate-400">(Opsional)</span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={value.rekomendasiPencacahan}
                    onChange={(e) =>
                      patch({ rekomendasiPencacahan: e.target.value })
                    }
                    placeholder="Isi jika ada rekomendasi (boleh dikosongkan)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                  />
                </div>
              </div>

              {/* P.18 Pengamatan Pengisian Dokumen */}
              <div className="space-y-2.5 rounded-xl border border-slate-200 p-4 bg-slate-50/50">
                <label className="block text-xs font-bold text-slate-800">
                  P.18 Pengamatan Pengisian Dokumen *
                </label>
                <div className="grid sm:grid-cols-2 gap-2">
                  {SPKRT_PENGAMATAN_OPTIONS.map((opt) => {
                    const active = value.pengisianDokumen === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        disabled={readOnly}
                        onClick={() => patch({ pengisianDokumen: opt.value })}
                        className={`text-left px-3 py-2.5 rounded-xl border text-xs transition cursor-pointer disabled:cursor-default ${
                          active
                            ? "border-sky-600 bg-sky-50 text-sky-950 font-semibold ring-1 ring-sky-600"
                            : "border-slate-200 bg-white hover:bg-slate-50 text-slate-700"
                        }`}
                      >
                        <span className="inline-block w-4 font-bold text-sky-700">
                          {opt.value}.
                        </span>
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Rekomendasi Hasil Pengisian Dokumen{" "}
                    <span className="font-normal text-slate-400">(Opsional)</span>
                  </label>
                  <input
                    type="text"
                    disabled={readOnly}
                    value={value.rekomendasiPengisian}
                    onChange={(e) =>
                      patch({ rekomendasiPengisian: e.target.value })
                    }
                    placeholder="Isi jika ada rekomendasi (boleh dikosongkan)"
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs disabled:bg-slate-100"
                  />
                </div>
              </div>
            </>
          )}

          {/* P.19 Kesimpulan & P.20 Saran */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                P.19 Kesimpulan Hasil Pengawasan *
              </label>
              <textarea
                rows={3}
                disabled={readOnly}
                value={value.kesimpulan}
                onChange={(e) => patch({ kesimpulan: e.target.value })}
                placeholder="Secara umum, kesimpulan pengawasan..."
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed disabled:bg-slate-100"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-800 mb-1">
                P.20 Saran Hasil Pengawasan{" "}
                <span className="font-normal text-slate-400">(Opsional)</span>
              </label>
              <textarea
                rows={3}
                disabled={readOnly}
                value={value.saran}
                onChange={(e) => patch({ saran: e.target.value })}
                placeholder="Isi saran untuk PPL jika ada (boleh dikosongkan)"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs leading-relaxed disabled:bg-slate-100"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setStep(1)}
              className="px-3.5 py-2 rounded-xl border border-slate-300 text-xs font-semibold text-slate-700 hover:bg-slate-50 cursor-pointer"
            >
              ← Kembali ke Bagian 1
            </button>

            <div className="flex items-center gap-2">
              {narrativeEditedManually ? (
                <button
                  type="button"
                  onClick={onResetNarrativeToAuto}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-50 border border-amber-300 text-amber-900 text-xs font-semibold hover:bg-amber-100 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  Sinkronkan Ulang Narasi LHP dari Form
                </button>
              ) : (
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                  <Sparkles className="w-3.5 h-3.5" />
                  Narasi LHP tersinkronisasi otomatis
                </span>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
