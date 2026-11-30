import type { Metadata, Viewport } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIPANDU — Sistem Informasi Perjalanan Dinas Terpadu",
  description:
    "Generator Laporan Hasil Perjalanan Dinas (LHP), Kalender Anti-Bentrok, dan Monitoring Geolokasi Lapangan.",
  manifest: "/manifest.json",
};

export const viewport: Viewport = {
  themeColor: "#0f4c81",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="id">
      <body className="font-sans min-h-screen bg-slate-50 text-slate-900">
        {children}
      </body>
    </html>
  );
}
