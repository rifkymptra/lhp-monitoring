"use client";

import { createContext, useContext, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  FilePlus2,
  FileStack,
  Images,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  Smartphone,
  Sparkles,
  UserCircle2,
} from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { cn } from "@/lib/utils";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { usePwa } from "@/components/PwaProvider";

const CurrentUserContext = createContext<CurrentUser | null>(null);

export function useCurrentUser(): CurrentUser | null {
  return useContext(CurrentUserContext);
}

export function AppShell({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname() || "";
  const router = useRouter();
  const pwa = usePwa();
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const navItems = [
    { href: "/dashboard", label: "Beranda", icon: LayoutDashboard },
    { href: "/photos", label: "Bank Foto", icon: Images },
    { href: "/lhp/new", label: "Buat LHP", icon: FilePlus2 },
    { href: "/rekap", label: "Rekap LHP", icon: FileStack },
    { href: "/calendar", label: "Kalender", icon: CalendarDays },
    ...(user.canMonitor
      ? [{ href: "/monitoring", label: "Monitoring", icon: MapPin }]
      : []),
    ...(user.role === "ADMIN"
      ? [
          { href: "/admin", label: "Admin", icon: Settings },
          { href: "/admin/forms", label: "Template Form", icon: Sparkles },
        ]
      : []),
    { href: "/profile", label: "Profil", icon: UserCircle2 },
  ];

  // 5 tab utama di HP (Pilihan 1: Beranda · Bank Foto · Buat LHP · Rekap · Kalender)
  const mobileBottomItems = [
    { href: "/dashboard", label: "Beranda", icon: LayoutDashboard },
    { href: "/photos", label: "Bank Foto", icon: Images },
    { href: "/lhp/new", label: "Buat LHP", icon: FilePlus2 },
    { href: "/rekap", label: "Rekap", icon: FileStack },
    { href: "/calendar", label: "Kalender", icon: CalendarDays },
  ];

  async function handleLogout() {
    setLoggingOut(true);
    try {
      await fetch("/api/auth/logout", { method: "POST" });
      router.push("/login");
      router.refresh();
    } finally {
      setLoggingOut(false);
      setLogoutConfirmOpen(false);
    }
  }

  return (
    <CurrentUserContext.Provider value={user}>
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      <ConfirmDialog
        open={logoutConfirmOpen}
        title="Keluar dari SIPANDU?"
        description="Anda akan keluar dari sesi akun saat ini dan perlu login kembali untuk melanjutkan."
        confirmLabel="Ya, Keluar"
        variant="warning"
        loading={loggingOut}
        onConfirm={handleLogout}
        onCancel={() => setLogoutConfirmOpen(false)}
      />

      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 z-30">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-white p-1.5 flex items-center justify-center shadow-sm shrink-0">
            <img
              src="/sipandu-icon.png"
              alt="Logo SIPANDU"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="font-bold text-lg tracking-tight leading-tight">
              SIPANDU
            </div>
            <div className="text-[11px] text-slate-400">
              Perjalanan Dinas Terpadu
            </div>
          </div>
        </div>

        <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active =
              pathname === item.href ||
              (item.href !== "/dashboard" &&
                item.href !== "/lhp/new" &&
                item.href !== "/admin" &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition",
                  active
                    ? "bg-sky-600 text-white shadow-sm"
                    : "text-slate-300 hover:bg-slate-800 hover:text-white"
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        <div className="p-4 border-t border-slate-800">
          <div className="rounded-xl bg-slate-800/70 p-3 mb-3">
            <div className="text-sm font-semibold text-white truncate">
              {user.name}
            </div>
            <div className="text-xs text-slate-400 truncate">
              @{user.username} · {user.role}
            </div>
            {user.ledTeamIds.length > 0 && (
              <span className="inline-block mt-1.5 text-[10px] font-semibold uppercase tracking-wider bg-sky-500/20 text-sky-300 px-2 py-0.5 rounded-full">
                Ketua Tim
              </span>
            )}
          </div>
          {pwa.canInstall && (
            <button
              type="button"
              onClick={pwa.triggerInstall}
              className="w-full mb-2 flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-semibold bg-sky-600/20 text-sky-200 hover:bg-sky-600/30 border border-sky-500/30 transition cursor-pointer"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Pasang Aplikasi
            </button>
          )}
          <button
            onClick={() => setLogoutConfirmOpen(true)}
            className="w-full flex items-center justify-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" />
            Keluar
          </button>
        </div>
      </aside>

      {/* Mobile Top Bar */}
      <header className="md:hidden sticky top-0 z-30 bg-slate-900 text-white px-4 py-3 flex items-center justify-between shadow-sm">
        <Link href="/dashboard" className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-lg bg-white p-1 flex items-center justify-center shadow-xs shrink-0">
            <img
              src="/sipandu-icon.png"
              alt="Logo SIPANDU"
              className="w-full h-full object-contain"
            />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">SIPANDU</div>
            <div className="text-[10px] text-slate-400 truncate max-w-[140px]">
              {user.name}
            </div>
          </div>
        </Link>
        <div className="flex items-center gap-1">
          {pwa.canInstall && (
            <button
              type="button"
              onClick={pwa.triggerInstall}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 mr-0.5 rounded-lg bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-semibold transition cursor-pointer shadow-xs"
              title="Pasang Aplikasi di HP"
            >
              <Smartphone className="w-3.5 h-3.5" />
              Pasang
            </button>
          )}
          {user.role === "ADMIN" && (
            <Link
              href="/admin"
              className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
              title="Panel Admin"
            >
              <Settings className="w-4 h-4" />
            </Link>
          )}
          <Link
            href="/profile"
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            title="Profil & TTD"
          >
            <UserCircle2 className="w-4 h-4" />
          </Link>
          <button
            onClick={() => setLogoutConfirmOpen(true)}
            className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
            title="Keluar"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-6 flex flex-col min-h-screen">
        <div className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
        <footer className="w-full max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2">
          <div className="border-t border-slate-200/70 pt-3 flex flex-col sm:flex-row items-center justify-between gap-1 text-[11px] text-slate-400">
            <span>SIPANDU · BPS Kabupaten Garut</span>
            <span>&copy; 2026 Dibuat oleh Rifky Maulana Putra</span>
          </div>
        </footer>
      </main>

      {/* Mobile Bottom Navigation — Material 3 Active Pill Style */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white/95 backdrop-blur-md border-t border-slate-200 px-2 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(15,23,42,0.06)]">
        {mobileBottomItems.map((item) => {
          const Icon = item.icon;
          const active =
            pathname === item.href ||
            (item.href !== "/dashboard" &&
              item.href !== "/lhp/new" &&
              pathname.startsWith(item.href));
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 py-0.5 min-w-[58px] transition-colors",
                active ? "text-sky-700" : "text-slate-500 active:text-slate-800"
              )}
            >
              <span
                className={cn(
                  "flex items-center justify-center w-12 h-7 rounded-full transition-all duration-200",
                  active
                    ? "bg-sky-500/15 text-sky-700"
                    : "bg-transparent hover:bg-slate-100"
                )}
              >
                <Icon
                  className={cn(
                    "w-[19px] h-[19px] transition-transform duration-200",
                    active && "scale-105 stroke-[2.3]"
                  )}
                />
              </span>
              <span
                className={cn(
                  "text-[10px] truncate transition-all",
                  active ? "font-bold text-sky-800" : "font-medium"
                )}
              >
                {item.label}
              </span>
            </Link>
          );
        })}
      </nav>
    </div>
    </CurrentUserContext.Provider>
  );
}
