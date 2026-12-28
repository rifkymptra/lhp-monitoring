"use client";

import { useEffect, useState } from "react";
import { MapPin, X } from "lucide-react";
import { formatGarutDestination } from "@/lib/garut-kelurahan";

interface WilayahOption {
  code: string;
  name: string;
}

// Cache ringan di memori browser agar daftar 42 Kecamatan & Desa tidak di-fetch berulang
let cachedKecamatan: WilayahOption[] | null = null;
const cachedDesaByKec = new Map<string, WilayahOption[]>();

interface GarutWilayahPickerProps {
  value: string;
  onChange: (next: string) => void;
  label?: string;
}

export function GarutWilayahPicker({
  value,
  onChange,
  label = "Rencana Lokasi Wilayah (boleh dikosongkan)",
}: GarutWilayahPickerProps) {
  const [kecList, setKecList] = useState<WilayahOption[]>(
    cachedKecamatan || []
  );
  const [desaList, setDesaList] = useState<WilayahOption[]>([]);
  const [kecCode, setKecCode] = useState("");
  const [kecName, setKecName] = useState("");
  const [desaCode, setDesaCode] = useState("");
  const [customMode, setCustomMode] = useState(false);

  // Muat 42 Kecamatan sekali
  useEffect(() => {
    if (cachedKecamatan) {
      setKecList(cachedKecamatan);
      return;
    }
    let active = true;
    fetch("/api/wilayah/garut")
      .then((r) => (r.ok ? r.json() : { kecamatan: [] }))
      .then((d) => {
        const list: WilayahOption[] = d.kecamatan || [];
        cachedKecamatan = list;
        if (active) setKecList(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Saat komponen pertama kali dibuka dengan nilai awal (mis. saat Geser/Ubah tanda),
  // coba cocokkan otomatis ke dropdown Kecamatan & Desa
  useEffect(() => {
    if (!value.trim()) {
      setKecCode("");
      setKecName("");
      setDesaCode("");
      return;
    }
    // Jika nilai saat ini sudah berasal dari pilihan dropdown sendiri, tidak perlu re-match
    if (kecCode) return;

    let active = true;
    fetch(`/api/wilayah/garut?match=${encodeURIComponent(value.trim())}`)
      .then((r) => (r.ok ? r.json() : { match: null }))
      .then((d) => {
        if (!active) return;
        if (d?.match?.kecCode) {
          setKecCode(d.match.kecCode);
          setKecName(d.match.kecName || "");
          setDesaCode(d.match.desaCode || "");
          setCustomMode(false);
        } else {
          setCustomMode(true);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Muat daftar Desa saat Kecamatan dipilih
  useEffect(() => {
    if (!kecCode) {
      setDesaList([]);
      return;
    }
    const fromCache = cachedDesaByKec.get(kecCode);
    if (fromCache) {
      setDesaList(fromCache);
      return;
    }
    let active = true;
    fetch(`/api/wilayah/garut?kdkec=${encodeURIComponent(kecCode)}`)
      .then((r) => (r.ok ? r.json() : { desa: [] }))
      .then((d) => {
        const list: WilayahOption[] = d.desa || [];
        cachedDesaByKec.set(kecCode, list);
        if (active) setDesaList(list);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [kecCode]);

  function handleKecChange(nextCode: string) {
    const found = kecList.find((k) => k.code === nextCode);
    const nextName = found?.name || "";
    setKecCode(nextCode);
    setKecName(nextName);
    setDesaCode("");
    onChange(nextName ? formatGarutDestination(nextName, "") : "");
  }

  function handleDesaChange(nextDesaCode: string) {
    const found = desaList.find((d) => d.code === nextDesaCode);
    const nextDesaName = found?.name || "";
    setDesaCode(nextDesaCode);
    onChange(formatGarutDestination(kecName, nextDesaName));
  }

  function handleClear() {
    setKecCode("");
    setKecName("");
    setDesaCode("");
    onChange("");
  }

  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <label className="block text-[11px] font-bold text-slate-700">
          {label}
        </label>
        <button
          type="button"
          onClick={() => {
            if (customMode) {
              setCustomMode(false);
              if (!kecCode) onChange("");
            } else {
              setCustomMode(true);
            }
          }}
          className="text-[11px] font-semibold text-violet-700 hover:underline cursor-pointer shrink-0"
        >
          {customMode ? "Pilih wilayah Garut" : "Tulis lokasi/catatan lain"}
        </button>
      </div>

      {customMode ? (
        <input
          type="text"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Contoh: BPS Provinsi Jawa Barat / catatan lain"
          className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs focus:ring-2 focus:ring-violet-600 focus:outline-none"
        />
      ) : (
        <div className="space-y-2">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <select
              value={kecCode}
              onChange={(e) => handleKecChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium focus:ring-2 focus:ring-violet-600 focus:outline-none"
            >
              <option value="">-- Kecamatan (opsional) --</option>
              {kecList.map((k) => (
                <option key={k.code} value={k.code}>
                  {k.name}
                </option>
              ))}
            </select>

            <select
              value={desaCode}
              disabled={!kecCode}
              onChange={(e) => handleDesaChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs font-medium disabled:bg-slate-100 disabled:text-slate-400 focus:ring-2 focus:ring-violet-600 focus:outline-none"
            >
              <option value="">
                {kecCode
                  ? "-- Desa / Kel. (opsional) --"
                  : "-- Pilih Kecamatan dulu --"}
              </option>
              {desaList.map((d) => (
                <option key={d.code} value={d.code}>
                  {d.name}
                </option>
              ))}
            </select>
          </div>

          {value && (
            <div className="flex items-center justify-between gap-2 rounded-lg bg-white border border-violet-200 px-2.5 py-1.5 text-[11px] font-semibold text-violet-900">
              <span className="inline-flex items-center gap-1.5 truncate">
                <MapPin className="w-3.5 h-3.5 text-violet-600 shrink-0" />
                <span className="truncate">{value}</span>
              </span>
              <button
                type="button"
                onClick={handleClear}
                aria-label="Hapus pilihan wilayah"
                className="p-0.5 rounded text-slate-400 hover:text-slate-700 cursor-pointer shrink-0"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
