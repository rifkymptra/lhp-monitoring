"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  CalendarDays,
  Compass,
  FilePlus2,
  LayoutDashboard,
  LogOut,
  MapPin,
  Settings,
  UserCircle2,
} from "lucide-react";
import type { CurrentUser } from "@/lib/auth";
import { cn } from "@/lib/utils";

export function AppShell({
  user,
  children,
}: {
  user: CurrentUser;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const router = useRouter();

  const navItems = [
    { href: "/dashboard", label: "Beranda", icon: LayoutDashboard },
    { href: "/calendar", label: "Kalender", icon: CalendarDays },
    { href: "/lhp/new", label: "Buat LHP", icon: FilePlus2 },
    ...(user.canMonitor
      ? [{ href: "/monitoring", label: "Monitoring", icon: MapPin }]
      : []),
    ...(user.role === "ADMIN"
      ? [{ href: "/admin", label: "Admin", icon: Settings }]
      : []),
    { href: "/profile", label: "Profil", icon: UserCircle2 },
  ];

  async function handleLogout() {
    await fetch("/api/auth/logout", { method: "POST" });
    router.push("/login");
    router.refresh();
  }

  return (
    <div className="min-h-screen flex flex-col md:flex-row bg-slate-50">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 bg-slate-900 text-slate-100 border-r border-slate-800 z-30">
        <div className="flex items-center gap-3 px-6 py-5 border-b border-slate-800">
          <div className="w-10 h-10 rounded-xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
            <Compass className="w-6 h-6" />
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
          <button
            onClick={handleLogout}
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
          <div className="w-8 h-8 rounded-lg bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
            <Compass className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-sm leading-tight">SIPANDU</div>
            <div className="text-[10px] text-slate-400 truncate max-w-[160px]">
              {user.name}
            </div>
          </div>
        </Link>
        <button
          onClick={handleLogout}
          className="p-2 rounded-lg text-slate-300 hover:bg-slate-800"
          title="Keluar"
        >
          <LogOut className="w-4 h-4" />
        </button>
      </header>

      {/* Main Content */}
      <main className="flex-1 md:pl-64 pb-20 md:pb-8">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-6">
          {children}
        </div>
      </main>

      {/* Mobile Bottom Navigation */}
      <nav className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-1 py-1.5 flex items-center justify-around shadow-lg">
        {navItems.slice(0, 5).map((item) => {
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
                "flex flex-col items-center gap-0.5 px-2 py-1 rounded-lg text-[10px] font-medium min-w-[54px]",
                active ? "text-sky-700" : "text-slate-500"
              )}
            >
              <Icon className={cn("w-5 h-5", active && "text-sky-700")} />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
