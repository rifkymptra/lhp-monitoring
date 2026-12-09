import type { Metadata, Viewport } from "next";
import { ToastProvider } from "@/components/ToastProvider";
import { PwaProvider } from "@/components/PwaProvider";
import "./globals.css";

export const metadata: Metadata = {
  title: "SIPANDU — Sistem Informasi Perjalanan Dinas Terpadu",
  description:
    "Generator Laporan Hasil Perjalanan Dinas (LHP), Kalender Anti-Bentrok, dan Monitoring Lapangan.",
  manifest: "/manifest.json",
  appleWebApp: {
    capable: true,
    title: "SIPANDU",
    statusBarStyle: "default",
  },
  icons: {
    icon: [
      { url: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { url: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
    apple: [
      {
        url: "/icons/apple-touch-icon.png",
        sizes: "180x180",
        type: "image/png",
      },
    ],
  },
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
        <ToastProvider>
          <PwaProvider>{children}</PwaProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
