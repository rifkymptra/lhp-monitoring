import Link from "next/link";
import { FileQuestion, Home } from "lucide-react";

export default function NotFoundPage() {
  return (
    <div className="min-h-screen bg-slate-50 flex items-center justify-center p-4">
      <div className="w-full max-w-md rounded-2xl bg-white border border-slate-200 shadow-lg p-7 text-center space-y-4">
        <div className="mx-auto w-14 h-14 rounded-2xl bg-sky-50 border border-sky-200 flex items-center justify-center text-sky-700">
          <FileQuestion className="w-7 h-7" />
        </div>

        <div className="space-y-1.5">
          <h1 className="text-lg font-bold text-slate-900">
            Halaman Tidak Ditemukan
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
            Data atau halaman yang Anda buka mungkin sudah dihapus atau alamatnya
            keliru. Silakan kembali ke Beranda SIPANDU.
          </p>
        </div>

        <div className="pt-2">
          <Link
            href="/dashboard"
            className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs sm:text-sm font-bold transition"
          >
            <Home className="w-4 h-4" />
            Kembali ke Beranda
          </Link>
        </div>

        <div className="pt-3 border-t border-slate-100 flex items-center justify-center gap-2 text-[11px] text-slate-400">
          <img
            src="/sipandu-icon.png"
            alt="SIPANDU"
            className="w-4 h-4 object-contain"
          />
          <span>SIPANDU · BPS Kabupaten Garut</span>
        </div>
      </div>
    </div>
  );
}
