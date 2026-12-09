"use client";

import { useState } from "react";
import { Download, Loader2 } from "lucide-react";
import { downloadFileSafely } from "@/lib/download-client";
import { useToast } from "@/components/ToastProvider";

interface DownloadButtonProps {
  url: string;
  fallbackFileName?: string;
  label: string;
  loadingLabel?: string;
  className?: string;
  iconClassName?: string;
  title?: string;
}

export function DownloadButton({
  url,
  fallbackFileName = "dokumen-sipandu",
  label,
  loadingLabel = "Menyiapkan...",
  className = "",
  iconClassName = "w-4 h-4",
  title,
}: DownloadButtonProps) {
  const toast = useToast();
  const [downloading, setDownloading] = useState(false);

  async function handleClick() {
    if (downloading) return;
    setDownloading(true);
    try {
      const result = await downloadFileSafely(url, fallbackFileName);
      if (result.ok) {
        toast.success("Berkas berhasil diunduh!", result.fileName);
      } else {
        toast.error(
          "Gagal mengunduh berkas",
          result.error || "Silakan coba beberapa saat lagi."
        );
      }
    } finally {
      setDownloading(false);
    }
  }

  return (
    <button
      type="button"
      disabled={downloading}
      onClick={handleClick}
      title={title}
      className={`disabled:opacity-65 cursor-pointer ${className}`}
    >
      {downloading ? (
        <Loader2 className={`${iconClassName} animate-spin shrink-0`} />
      ) : (
        <Download className={`${iconClassName} shrink-0`} />
      )}
      <span>{downloading ? loadingLabel : label}</span>
    </button>
  );
}
