"use client";

import { useEffect } from "react";
import Link from "next/link";
import { AlertTriangle, Home, RotateCcw } from "lucide-react";

export default function GlobalAppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error("SIPANDU UI Error:", error);
  }, [error]);

  return (
    <div className="min-h-[75vh] flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-lg p-7 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-amber-50 border border-amber-200 flex items-center justify-center text-amber-600">
          <AlertTriangle className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-slate-900">
            Maaf, Terjadi Kendala Sementara
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Halaman tidak dapat dimuat dengan sempurna saat ini. Data Anda tetap
            aman — silakan muat ulang atau kembali ke Beranda.
          </p>
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-center gap-2.5 pt-2">
          <button
            type="button"
            onClick={() => reset()}
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold transition cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" />
            Coba Muat Ulang
          </button>
          <Link
            href="/dashboard"
            className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-slate-700 text-xs sm:text-sm font-semibold transition"
          >
            <Home className="w-4 h-4" />
            Kembali ke Beranda
          </Link>
        </div>

        <p className="text-[11px] text-slate-400 pt-2">
          Jika kendala berlanjut, silakan hubungi Admin BPS Kabupaten Garut.
        </p>
      </div>
    </div>
  );
}
