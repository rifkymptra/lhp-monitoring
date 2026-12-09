"use client";

import { useEffect, useState } from "react";
import dynamic from "next/dynamic";
import Link from "next/link";
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Eye,
  FileStack,
  HelpCircle,
  Loader2,
  MapPin,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";
import { DownloadButton } from "@/components/DownloadButton";
import type { MapPinItem } from "@/components/MonitoringMap";

const MonitoringMap = dynamic(
  () => import("@/components/MonitoringMap").then((m) => m.MonitoringMap),
  {
    ssr: false,
    loading: () => (
      <div className="w-full h-[400px] rounded-2xl border border-slate-200 bg-slate-100 flex items-center justify-center text-slate-400 text-sm">
        <Loader2 className="w-5 h-5 animate-spin mr-2" /> Memuat peta lokasi...
      </div>
    ),
  }
);

interface MonitoringTeam {
  id: string;
  code: string;
  name: string;
  color: string;
}

interface MonitoringItem {
  id: string;
  userName: string;
  username: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  overallGpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
  photoCount: number;
  photos: Array<{
    id: string;
    latitude: number | null;
    longitude: number | null;
    source: "LIVE_CAMERA" | "UPLOAD";
    gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
  }>;
}

export default function MonitoringPage() {
  const [teams, setTeams] = useState<MonitoringTeam[]>([]);
  const [items, setItems] = useState<MonitoringItem[]>([]);
  const [mapPins, setMapPins] = useState<MapPinItem[]>([]);
  const [summary, setSummary] = useState({
    total: 0,
    verified: 0,
    mismatch: 0,
    noGps: 0,
  });

  const [teamId, setTeamId] = useState("");
  const [month, setMonth] = useState("");
  const [gpsStatus, setGpsStatus] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    setLoading(true);
    const params = new URLSearchParams();
    if (teamId) params.set("teamId", teamId);
    if (month) params.set("month", month);
    if (gpsStatus) params.set("gpsStatus", gpsStatus);

    fetch(`/api/monitoring?${params.toString()}`)
      .then(async (r) => {
        const d = await r.json();
        if (!r.ok) throw new Error(d.error || "Gagal memuat monitoring");
        return d;
      })
      .then((data) => {
        if (!active) return;
        setTeams(data.teams || []);
        setItems(data.items || []);
        setMapPins(data.mapPins || []);
        setSummary(
          data.summary || { total: 0, verified: 0, mismatch: 0, noGps: 0 }
        );
        setError("");
      })
      .catch((err) => {
        if (active) setError(err.message);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [teamId, month, gpsStatus]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Monitoring Lapangan &amp; Geolokasi
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Pantau bukti koordinat foto LHP anggota tim pada peta secara
            real-time.
          </p>
        </div>

        <Link
          href="/rekap?tab=tim"
          className="inline-flex items-center gap-2 self-start sm:self-center px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold shadow-xs transition"
        >
          <FileStack className="w-4 h-4" />
          Rekap &amp; Ekspor Gabungan Tim
        </Link>
      </div>

      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total LHP</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {summary.total}
          </div>
        </div>
        <div className="bg-emerald-50/70 rounded-2xl border border-emerald-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1">
            <CheckCircle2 className="w-3.5 h-3.5" /> Terverifikasi GPS
          </div>
          <div className="text-2xl font-bold text-emerald-700 mt-1">
            {summary.verified}
          </div>
        </div>
        <div className="bg-amber-50/70 rounded-2xl border border-amber-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-amber-800 flex items-center gap-1">
            <AlertTriangle className="w-3.5 h-3.5" /> Tanggal Foto Beda
          </div>
          <div className="text-2xl font-bold text-amber-700 mt-1">
            {summary.mismatch}
          </div>
        </div>
        <div className="bg-slate-100/80 rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-semibold text-slate-600 flex items-center gap-1">
            <HelpCircle className="w-3.5 h-3.5" /> Tanpa Data Lokasi
          </div>
          <div className="text-2xl font-bold text-slate-700 mt-1">
            {summary.noGps}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs grid sm:grid-cols-3 gap-3">
        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Filter Tim / Kegiatan
          </label>
          <select
            value={teamId}
            onChange={(e) => setTeamId(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Tim yang Anda Pantau</option>
            {teams.map((t) => (
              <option key={t.id} value={t.id}>
                [{t.code}] {t.name}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Filter Bulan
          </label>
          <input
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-1">
            Status Geolokasi
          </label>
          <select
            value={gpsStatus}
            onChange={(e) => setGpsStatus(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="">Semua Status</option>
            <option value="VERIFIED">GPS Terverifikasi</option>
            <option value="DATE_MISMATCH">Tanggal Foto Berbeda</option>
            <option value="NO_GPS">Tanpa Data Lokasi</option>
          </select>
        </div>
      </div>

      {/* Interactive Map */}
      <div className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="font-bold text-slate-900 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-sky-700" />
            Peta Sebaran Titik Foto ({mapPins.length} titik terdeteksi)
          </h2>
          <div className="flex items-center gap-3 text-[11px] font-medium text-slate-500">
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-emerald-600" />
              Terverifikasi
            </span>
            <span className="flex items-center gap-1">
              <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
              Tanggal Beda
            </span>
          </div>
        </div>
        <MonitoringMap pins={mapPins} />
      </div>

      {/* Table */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-x-auto">
        {loading ? (
          <div className="py-16 flex justify-center text-slate-400">
            <Loader2 className="w-5 h-5 animate-spin mr-2" /> Memuat data...
          </div>
        ) : items.length === 0 ? (
          <div className="py-12 text-center text-sm text-slate-500">
            Belum ada LHP yang sesuai dengan filter.
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="bg-slate-50 border-b border-slate-200 text-left text-xs font-bold text-slate-500 uppercase">
              <tr>
                <th className="px-4 py-3">Pegawai &amp; Tanggal</th>
                <th className="px-4 py-3">Kegiatan &amp; Tujuan</th>
                <th className="px-4 py-3">Status GPS</th>
                <th className="px-4 py-3 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item) => {
                const firstGeo = item.photos.find(
                  (p) => p.latitude !== null && p.longitude !== null
                );
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="px-4 py-3">
                      <div className="font-semibold text-slate-900">
                        {item.userName}
                      </div>
                      <div className="text-xs text-slate-500">
                        {formatIndonesianDate(item.taskDate)} · {item.status}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className="inline-block px-2 py-0.5 rounded-full text-[10px] font-bold text-white mb-1"
                        style={{ backgroundColor: item.teamColor }}
                      >
                        {item.teamCode}
                      </span>
                      <div className="font-medium text-slate-800">
                        {item.destination}
                      </div>
                      <div className="text-xs text-slate-400">
                        {item.photoCount} foto
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      {item.overallGpsStatus === "VERIFIED" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Terverifikasi
                        </span>
                      ) : item.overallGpsStatus === "DATE_MISMATCH" ? (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-amber-100 text-amber-800">
                          <AlertTriangle className="w-3.5 h-3.5" /> Tanggal Beda
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-semibold bg-slate-100 text-slate-600">
                          Tanpa GPS
                        </span>
                      )}
                      {firstGeo && (
                        <div className="mt-1">
                          <a
                            href={`https://www.google.com/maps?q=${firstGeo.latitude},${firstGeo.longitude}`}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1 text-[11px] font-mono text-sky-700 hover:underline"
                          >
                            {firstGeo.latitude?.toFixed(4)},{" "}
                            {firstGeo.longitude?.toFixed(4)}
                            <ExternalLink className="w-3 h-3" />
                          </a>
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/lhp/${item.id}`}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-200 text-xs font-semibold text-slate-700 hover:bg-slate-100"
                        >
                          <Eye className="w-3.5 h-3.5" /> Detail
                        </Link>
                        <DownloadButton
                          url={`/api/lhps/${item.id}/pdf`}
                          fallbackFileName={`LHP_${item.teamCode}_${item.taskDate}.pdf`}
                          label="PDF"
                          loadingLabel="..."
                          iconClassName="w-3.5 h-3.5"
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-rose-200 bg-rose-50 text-xs font-semibold text-rose-700 hover:bg-rose-100"
                          title="Unduh PDF"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
