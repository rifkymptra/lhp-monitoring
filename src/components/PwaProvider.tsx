"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { PlusSquare, Share, Smartphone, X } from "lucide-react";
import { useToast } from "@/components/ToastProvider";

interface BeforeInstallPromptEvent extends Event {
  readonly platforms: string[];
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

interface PwaContextValue {
  canInstall: boolean;
  isStandalone: boolean;
  isIos: boolean;
  triggerInstall: () => Promise<void>;
}

const PwaContext = createContext<PwaContextValue | null>(null);

export function PwaProvider({ children }: { children: React.ReactNode }) {
  const toast = useToast();
  const [deferredPrompt, setDeferredPrompt] =
    useState<BeforeInstallPromptEvent | null>(null);
  const [isStandalone, setIsStandalone] = useState(false);
  const [isIos, setIsIos] = useState(false);
  const [iosGuideOpen, setIosGuideOpen] = useState(false);

  useEffect(() => {
    // 1. Cek apakah sudah berjalan sebagai aplikasi terpasang (standalone)
    const standaloneMatch =
      window.matchMedia?.("(display-mode: standalone)").matches ||
      Boolean((window.navigator as { standalone?: boolean }).standalone);
    setIsStandalone(standaloneMatch);

    // 2. Deteksi perangkat iOS (Safari tidak memicu beforeinstallprompt)
    const ua = window.navigator.userAgent || "";
    const iosDevice =
      /iphone|ipad|ipod/i.test(ua) &&
      !("MSStream" in window);
    setIsIos(iosDevice);

    // 3. Daftarkan Service Worker aman (/sw.js)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker
        .register("/sw.js", { scope: "/" })
        .catch((err) => {
          console.warn("SW registration skipped:", err);
        });
    }

    // 4. Tangkap event beforeinstallprompt (Android Chrome / Edge / Desktop)
    const handleBeforeInstall = (e: Event) => {
      e.preventDefault();
      setDeferredPrompt(e as BeforeInstallPromptEvent);
    };

    const handleInstalled = () => {
      setIsStandalone(true);
      setDeferredPrompt(null);
      setIosGuideOpen(false);
      toast.success(
        "SIPANDU berhasil dipasang!",
        "Anda kini dapat membuka SIPANDU langsung dari layar utama HP."
      );
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);

    return () => {
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, [toast]);

  const triggerInstall = useCallback(async () => {
    if (deferredPrompt) {
      await deferredPrompt.prompt();
      const choice = await deferredPrompt.userChoice;
      if (choice.outcome === "accepted") {
        setDeferredPrompt(null);
      }
      return;
    }

    if (isIos) {
      setIosGuideOpen(true);
    }
  }, [deferredPrompt, isIos]);

  const canInstall = !isStandalone && (Boolean(deferredPrompt) || isIos);

  const value = useMemo<PwaContextValue>(
    () => ({
      canInstall,
      isStandalone,
      isIos,
      triggerInstall,
    }),
    [canInstall, isStandalone, isIos, triggerInstall]
  );

  return (
    <PwaContext.Provider value={value}>
      {children}

      {/* Modal Panduan Singkat Khusus iPhone / iPad (Safari) */}
      {iosGuideOpen && (
        <div
          className="fixed inset-0 z-[65] flex items-center justify-center bg-slate-900/60 backdrop-blur-[2px] p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl bg-white shadow-2xl border border-slate-200 p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-50 text-sky-700 flex items-center justify-center shrink-0">
                  <Smartphone className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900">
                    Pasang SIPANDU di iPhone
                  </h3>
                  <p className="text-[11px] text-slate-500">
                    Hanya 2 langkah lewat Safari
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setIosGuideOpen(false)}
                className="p-1 rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-600 cursor-pointer"
                aria-label="Tutup"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <ol className="space-y-3 text-xs text-slate-700">
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-sky-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  1
                </span>
                <span>
                  Ketuk ikon{" "}
                  <strong className="inline-flex items-center gap-1 text-slate-900">
                    <Share className="w-3.5 h-3.5 text-sky-700" /> Bagikan
                    (Share)
                  </strong>{" "}
                  di bagian bawah layar Safari.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <span className="w-5 h-5 rounded-full bg-sky-700 text-white font-bold text-[11px] flex items-center justify-center shrink-0 mt-0.5">
                  2
                </span>
                <span>
                  Gulir sedikit ke bawah lalu pilih{" "}
                  <strong className="inline-flex items-center gap-1 text-slate-900">
                    <PlusSquare className="w-3.5 h-3.5 text-sky-700" />{" "}
                    Tambahkan ke Layar Utama
                  </strong>
                  , kemudian ketuk <strong>Tambah</strong>.
                </span>
              </li>
            </ol>

            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="w-full py-2 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-xs font-semibold cursor-pointer"
            >
              Mengerti
            </button>
          </div>
        </div>
      )}
    </PwaContext.Provider>
  );
}

export function usePwa(): PwaContextValue {
  const ctx = useContext(PwaContext);
  if (!ctx) {
    throw new Error("usePwa harus dipanggil di dalam PwaProvider");
  }
  return ctx;
}
