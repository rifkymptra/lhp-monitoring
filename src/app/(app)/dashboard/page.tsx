"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CheckCircle2,
  Clock,
  Download,
  FilePlus2,
  FileText,
  Loader2,
  MapPin,
  Pencil,
  Trash2,
  AlertTriangle,
} from "lucide-react";
import { formatIndonesianDate } from "@/lib/utils";

interface LhpPhotoItem {
  id: string;
  imageUrl: string;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
}

interface LhpItem {
  id: string;
  teamId: string;
  teamCode: string;
  teamName: string;
  teamColor: string;
  taskDate: string;
  destination: string;
  perihal: string;
  status: "DRAFT" | "FINAL";
  photos: LhpPhotoItem[];
}

export default function DashboardPage() {
  const [lhps, setLhps] = useState<LhpItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterStatus, setFilterStatus] = useState<"ALL" | "DRAFT" | "FINAL">(
    "ALL"
  );
  const [deletingId, setDeletingId] = useState<string | null>(null);

  async function loadLhps() {
    setLoading(true);
    try {
      const res = await fetch("/api/lhps");
      if (res.ok) {
        const data = await res.json();
        setLhps(data.lhps || []);
      }
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    loadLhps();
  }, []);

  async function handleDelete(id: string) {
    if (!confirm("Hapus LHP ini? Tanggal tugas tersebut akan kembali kosong.")) {
      return;
    }
    setDeletingId(id);
    try {
      const res = await fetch(`/api/lhps/${id}`, { method: "DELETE" });
      if (res.ok) {
        setLhps((prev) => prev.filter((item) => item.id !== id));
      }
    } finally {
      setDeletingId(null);
    }
  }

  const filtered =
    filterStatus === "ALL"
      ? lhps
      : lhps.filter((item) => item.status === filterStatus);

  const totalFinal = lhps.filter((l) => l.status === "FINAL").length;
  const totalDraft = lhps.filter((l) => l.status === "DRAFT").length;
  const totalVerified = lhps.filter((l) =>
    l.photos.some((p) => p.gpsStatus === "VERIFIED")
  ).length;

  function renderGpsBadge(photos: LhpPhotoItem[]) {
    if (photos.some((p) => p.gpsStatus === "VERIFIED")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-emerald-50 text-emerald-700 border border-emerald-200">
          <MapPin className="w-3 h-3" /> GPS Terverifikasi
        </span>
      );
    }
    if (photos.some((p) => p.gpsStatus === "DATE_MISMATCH")) {
      return (
        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
          <AlertTriangle className="w-3 h-3" /> Tanggal Foto Beda
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-slate-100 text-slate-600 border border-slate-200">
        Tanpa GPS
      </span>
    );
  }

  return (
    <div className="space-y-6">
      {/* Header & Quick Actions */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            Laporan Hasil Perjalanan Saya
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Buat LHP langsung dari lapangan atau lengkapi draft Anda kapan saja.
          </p>
        </div>
        <div className="flex items-center gap-2.5">
          <Link
            href="/calendar"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-sm font-medium text-slate-700 transition"
          >
            <CalendarDays className="w-4 h-4 text-sky-600" />
            Kalender
          </Link>
          <Link
            href="/lhp/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold shadow-sm transition"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP Baru
          </Link>
        </div>
      </div>

      {/* KPI Summary */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Total LHP</div>
          <div className="text-2xl font-bold text-slate-900 mt-1">
            {lhps.length}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Final</div>
          <div className="text-2xl font-bold text-sky-700 mt-1">
            {totalFinal}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">Draft</div>
          <div className="text-2xl font-bold text-amber-600 mt-1">
            {totalDraft}
          </div>
        </div>
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-xs">
          <div className="text-xs font-medium text-slate-500">
            GPS Terverifikasi
          </div>
          <div className="text-2xl font-bold text-emerald-600 mt-1">
            {totalVerified}
          </div>
        </div>
      </div>

      {/* Filter Pills */}
      <div className="flex items-center gap-2">
        {(["ALL", "FINAL", "DRAFT"] as const).map((tab) => (
          <button
            key={tab}
            onClick={() => setFilterStatus(tab)}
            className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition cursor-pointer ${
              filterStatus === tab
                ? "bg-slate-900 text-white"
                : "bg-white border border-slate-200 text-slate-600 hover:bg-slate-100"
            }`}
          >
            {tab === "ALL" ? "Semua" : tab === "FINAL" ? "Final" : "Draft"}
          </button>
        ))}
      </div>

      {/* LHP List */}
      {loading ? (
        <div className="flex items-center justify-center py-16 text-slate-400">
          <Loader2 className="w-6 h-6 animate-spin mr-2" /> Memuat daftar LHP...
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white rounded-2xl border border-dashed border-slate-300 p-10 text-center">
          <FileText className="w-10 h-10 text-slate-300 mx-auto mb-3" />
          <h3 className="font-semibold text-slate-800">Belum ada LHP</h3>
          <p className="text-sm text-slate-500 mt-1 mb-5">
            Klik tombol di bawah untuk membuat laporan perjalanan dinas pertama
            Anda.
          </p>
          <Link
            href="/lhp/new"
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold"
          >
            <FilePlus2 className="w-4 h-4" />
            Buat LHP Pertama
          </Link>
        </div>
      ) : (
        <div className="grid gap-3.5">
          {filtered.map((item) => (
            <div
              key={item.id}
              className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-xs hover:border-sky-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className="inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold text-white"
                    style={{ backgroundColor: item.teamColor || "#0284c7" }}
                  >
                    {item.teamCode}
                  </span>
                  <span className="text-xs font-semibold text-slate-700">
                    {formatIndonesianDate(item.taskDate)}
                  </span>
                  {item.status === "FINAL" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-sky-50 text-sky-700 border border-sky-200">
                      <CheckCircle2 className="w-3 h-3" /> Final
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-amber-50 text-amber-700 border border-amber-200">
                      <Clock className="w-3 h-3" /> Draft
                    </span>
                  )}
                  {renderGpsBadge(item.photos)}
                </div>

                <Link
                  href={`/lhp/${item.id}`}
                  className="block text-base font-bold text-slate-900 hover:text-sky-700 truncate"
                >
                  {item.destination}
                </Link>
                <p className="text-xs text-slate-500 line-clamp-1">
                  {item.perihal} · {item.photos.length} foto dokumentasi
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <a
                  href={`/api/lhps/${item.id}/docx`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-sky-50 hover:border-sky-300 text-xs font-semibold text-slate-700 transition"
                  title="Unduh Word (.docx)"
                >
                  <Download className="w-3.5 h-3.5 text-sky-700" />
                  DOCX
                </a>
                <a
                  href={`/api/lhps/${item.id}/pdf`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 hover:bg-rose-50 hover:border-rose-300 text-xs font-semibold text-slate-700 transition"
                  title="Unduh PDF"
                >
                  <Download className="w-3.5 h-3.5 text-rose-600" />
                  PDF
                </a>
                <Link
                  href={`/lhp/${item.id}`}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-900 hover:bg-slate-800 text-white text-xs font-semibold transition"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  Edit
                </Link>
                <button
                  onClick={() => handleDelete(item.id)}
                  disabled={deletingId === item.id}
                  className="p-2 rounded-xl border border-slate-200 text-slate-400 hover:text-red-600 hover:bg-red-50 hover:border-red-200 transition cursor-pointer"
                  title="Hapus LHP"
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
