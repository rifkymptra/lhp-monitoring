"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Info,
  X,
} from "lucide-react";

export type ToastVariant = "success" | "error" | "info" | "warning";

interface ToastItem {
  id: string;
  variant: ToastVariant;
  title: string;
  description?: string;
  duration: number;
  closing?: boolean;
}

interface ToastContextValue {
  show: (opts: {
    variant?: ToastVariant;
    title: string;
    description?: string;
    duration?: number;
  }) => void;
  success: (title: string, description?: string, duration?: number) => void;
  error: (title: string, description?: string, duration?: number) => void;
  info: (title: string, description?: string, duration?: number) => void;
  warning: (title: string, description?: string, duration?: number) => void;
}

const ToastContext = createContext<ToastContextValue | null>(null);

const VARIANT_CONFIG: Record<
  ToastVariant,
  {
    iconBg: string;
    barBg: string;
    borderAccent: string;
    Icon: typeof CheckCircle2;
  }
> = {
  success: {
    iconBg: "bg-emerald-50 text-emerald-600 ring-1 ring-emerald-200/70",
    barBg: "bg-emerald-500",
    borderAccent: "border-emerald-200/80",
    Icon: CheckCircle2,
  },
  error: {
    iconBg: "bg-rose-50 text-rose-600 ring-1 ring-rose-200/70",
    barBg: "bg-rose-500",
    borderAccent: "border-rose-200/80",
    Icon: AlertCircle,
  },
  warning: {
    iconBg: "bg-amber-50 text-amber-600 ring-1 ring-amber-200/70",
    barBg: "bg-amber-500",
    borderAccent: "border-amber-200/80",
    Icon: AlertTriangle,
  },
  info: {
    iconBg: "bg-sky-50 text-sky-700 ring-1 ring-sky-200/70",
    barBg: "bg-sky-600",
    borderAccent: "border-sky-200/80",
    Icon: Info,
  },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, ReturnType<typeof setTimeout>>>(
    new Map()
  );

  const dismiss = useCallback((id: string) => {
    const existingTimer = timersRef.current.get(id);
    if (existingTimer) {
      clearTimeout(existingTimer);
      timersRef.current.delete(id);
    }
    setToasts((prev) =>
      prev.map((t) => (t.id === id ? { ...t, closing: true } : t))
    );
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 180);
  }, []);

  const show = useCallback(
    ({
      variant = "success",
      title,
      description,
      duration,
    }: {
      variant?: ToastVariant;
      title: string;
      description?: string;
      duration?: number;
    }) => {
      const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
      const ms = duration ?? (variant === "error" ? 5500 : 3800);

      setToasts((prev) => {
        const trimmed = prev.length >= 4 ? prev.slice(prev.length - 3) : prev;
        return [...trimmed, { id, variant, title, description, duration: ms }];
      });

      const timer = setTimeout(() => {
        dismiss(id);
      }, ms);
      timersRef.current.set(id, timer);
    },
    [dismiss]
  );

  const value = useMemo<ToastContextValue>(
    () => ({
      show,
      success: (title, description, duration) =>
        show({ variant: "success", title, description, duration }),
      error: (title, description, duration) =>
        show({ variant: "error", title, description, duration }),
      info: (title, description, duration) =>
        show({ variant: "info", title, description, duration }),
      warning: (title, description, duration) =>
        show({ variant: "warning", title, description, duration }),
    }),
    [show]
  );

  return (
    <ToastContext.Provider value={value}>
      {children}

      {/* Global Toast Viewport — responsif desktop & mobile, tetap tampil lintas halaman */}
      <div
        aria-live="polite"
        aria-atomic="false"
        className="fixed top-16 md:top-5 right-3 left-3 md:left-auto md:w-[360px] z-[70] flex flex-col gap-2.5 pointer-events-none"
      >
        {toasts.map((t) => {
          const cfg = VARIANT_CONFIG[t.variant];
          const Icon = cfg.Icon;
          return (
            <div
              key={t.id}
              role="status"
              className={`pointer-events-auto relative overflow-hidden rounded-2xl bg-white/95 backdrop-blur-md border ${cfg.borderAccent} shadow-lg shadow-slate-900/10 ${
                t.closing ? "sipandu-toast-out" : "sipandu-toast-in"
              }`}
            >
              <div className="flex items-start gap-3 px-3.5 py-3">
                <div
                  className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${cfg.iconBg}`}
                >
                  <Icon className="w-4 h-4" />
                </div>
                <div className="min-w-0 flex-1 pt-0.5">
                  <div className="text-[13px] font-bold text-slate-900 leading-snug">
                    {t.title}
                  </div>
                  {t.description && (
                    <p className="text-xs text-slate-600 mt-0.5 leading-relaxed">
                      {t.description}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => dismiss(t.id)}
                  aria-label="Tutup notifikasi"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-100 transition cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="h-[2.5px] w-full bg-slate-100">
                <div
                  className={`h-full ${cfg.barBg} sipandu-toast-bar`}
                  style={{ animationDuration: `${t.duration}ms` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast(): ToastContextValue {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error("useToast harus dipanggil di dalam ToastProvider");
  }
  return ctx;
}
