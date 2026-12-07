"use client";

import { useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  MapPin,
  RefreshCw,
  X,
  AlertTriangle,
} from "lucide-react";
import type { ExtractedPhotoPayload, LiveGpsResult } from "@/lib/photo-client";

interface LiveCameraModalProps {
  open: boolean;
  onClose: () => void;
  onCaptured: (payload: ExtractedPhotoPayload) => void;
  onFallbackNativeCamera: () => void;
}

export function LiveCameraModal({
  open,
  onClose,
  onCaptured,
  onFallbackNativeCamera,
}: LiveCameraModalProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);

  const [gps, setGps] = useState<LiveGpsResult>({
    latitude: null,
    longitude: null,
    accuracyMeters: null,
  });

  // 1. Jalankan kamera live & watchPosition GPS saat modal terbuka
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCameraError("");
    setCameraReady(false);

    async function startCamera() {
      if (!window.isSecureContext) {
        setCameraError(
          "Kamera langsung & GPS membutuhkan HTTPS (misal link Vercel atau Port Forward HTTPS *.devtunnels.ms, bukan http://IP)."
        );
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          "Browser tidak mendukung kamera dalam aplikasi. Gunakan tombol Kamera Bawaan HP di bawah."
        );
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: facingMode },
            width: { ideal: 1600 },
            height: { ideal: 1200 },
          },
          audio: false,
        });

        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play().catch(() => {});
          setCameraReady(true);
        }
      } catch (err) {
        if (!cancelled) {
          const msg =
            err instanceof Error && err.name === "NotAllowedError"
              ? "Izin kamera ditolak oleh browser. Aktifkan izin Kamera lalu coba lagi."
              : "Tidak dapat membuka kamera langsung. Coba gunakan Kamera Bawaan HP.";
          setCameraError(msg);
        }
      }
    }

    startCamera();

    // Pantau GPS real-time secara terus-menerus selama viewfinder aktif
    let watchId: number | null = null;
    if (window.isSecureContext && navigator.geolocation) {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          if (cancelled) return;
          setGps({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: Math.round(pos.coords.accuracy),
            error: undefined,
          });
        },
        (err) => {
          if (cancelled) return;
          let msg = "Gagal membaca GPS.";
          if (err.code === err.PERMISSION_DENIED) {
            msg = "Izin Lokasi ditolak browser.";
          } else if (err.code === err.POSITION_UNAVAILABLE) {
            msg = "Sinyal GPS belum ditemukan.";
          }
          setGps((prev) => ({ ...prev, error: msg }));
        },
        {
          enableHighAccuracy: true,
          timeout: 15000,
          maximumAge: 5000,
        }
      );
    } else if (!window.isSecureContext) {
      setGps({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: "GPS butuh HTTPS",
      });
    }

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
      if (watchId !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchId);
      }
    };
  }, [open, facingMode]);

  if (!open) return null;

  async function handleSnap() {
    const video = videoRef.current;
    if (!video || !cameraReady || capturing) return;
    setCapturing(true);

    try {
      const vw = video.videoWidth || 1280;
      const vh = video.videoHeight || 960;
      const maxDim = 1400;
      let width = vw;
      let height = vh;
      if (width > maxDim || height > maxDim) {
        if (width >= height) {
          height = Math.round((height * maxDim) / width);
          width = maxDim;
        } else {
          width = Math.round((width * maxDim) / height);
          height = maxDim;
        }
      }

      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(video, 0, 0, width, height);

      const blob = await new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", 0.82)
      );
      if (!blob) return;

      const file = new File([blob], `sipandu-live-${Date.now()}.jpg`, {
        type: "image/jpeg",
        lastModified: Date.now(),
      });

      const sizeKb = Math.round(file.size / 1024);

      onCaptured({
        file,
        source: "LIVE_CAMERA",
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMeters: gps.accuracyMeters,
        capturedAt: new Date().toISOString(),
        exifDevice: "Kamera Live SIPANDU",
        originalSizeKb: sizeKb,
        compressedSizeKb: sizeKb,
        gpsDiagnostic:
          gps.latitude === null
            ? gps.error ||
              "GPS belum terkunci saat foto dijepret. Tunggu hingga indikator GPS berwarna hijau."
            : undefined,
      });
      onClose();
    } finally {
      setCapturing(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/95 flex flex-col">
      {/* Top Bar */}
      <div className="flex items-center justify-between px-4 py-3 text-white border-b border-slate-800">
        <div className="flex items-center gap-2 text-sm font-bold">
          <Camera className="w-4 h-4 text-sky-400" />
          Kamera Lapangan + GPS
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Live GPS HUD */}
      <div className="px-4 py-2 bg-slate-900 flex items-center justify-center">
        {gps.latitude !== null && gps.longitude !== null ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/20 text-emerald-300 border border-emerald-500/40">
            <MapPin className="w-3.5 h-3.5" />
            GPS Terkunci ({gps.latitude.toFixed(5)}, {gps.longitude.toFixed(5)})
            {gps.accuracyMeters ? ` · ±${gps.accuracyMeters}m` : ""}
          </span>
        ) : gps.error ? (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-amber-500/20 text-amber-300 border border-amber-500/40">
            <AlertTriangle className="w-3.5 h-3.5" />
            {gps.error}
          </span>
        ) : (
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-sky-500/20 text-sky-300 border border-sky-500/40">
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
            Mencari sinyal GPS HP...
          </span>
        )}
      </div>

      {/* Viewfinder */}
      <div className="flex-1 relative flex items-center justify-center overflow-hidden bg-black">
        {cameraError ? (
          <div className="max-w-sm mx-auto p-6 text-center text-white space-y-4">
            <AlertTriangle className="w-10 h-10 text-amber-400 mx-auto" />
            <p className="text-sm text-slate-200 leading-relaxed">
              {cameraError}
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onFallbackNativeCamera();
              }}
              className="px-4 py-2.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white text-xs font-semibold cursor-pointer"
            >
              Gunakan Kamera Bawaan HP
            </button>
          </div>
        ) : (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-contain"
            />
            {!cameraReady && (
              <div className="absolute inset-0 flex items-center justify-center text-slate-300 text-sm">
                <Loader2 className="w-5 h-5 animate-spin mr-2" />
                Membuka kamera...
              </div>
            )}
          </>
        )}
      </div>

      {/* Bottom Controls */}
      <div className="px-6 py-5 bg-slate-900 border-t border-slate-800 flex items-center justify-between max-w-md w-full mx-auto">
        <button
          type="button"
          onClick={() => {
            onClose();
            onFallbackNativeCamera();
          }}
          className="text-xs font-semibold text-slate-300 hover:text-white underline cursor-pointer"
        >
          Kamera Bawaan
        </button>

        <button
          type="button"
          onClick={handleSnap}
          disabled={!cameraReady || capturing}
          className="w-16 h-16 rounded-full bg-white border-4 border-sky-500 flex items-center justify-center shadow-lg active:scale-95 disabled:opacity-40 transition cursor-pointer"
          aria-label="Jepret Foto"
        >
          {capturing ? (
            <Loader2 className="w-6 h-6 text-sky-700 animate-spin" />
          ) : (
            <div className="w-12 h-12 rounded-full bg-sky-600" />
          )}
        </button>

        <button
          type="button"
          onClick={() =>
            setFacingMode((m) => (m === "environment" ? "user" : "environment"))
          }
          className="p-2.5 rounded-full bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
          title="Ganti Kamera Depan/Belakang"
        >
          <RefreshCw className="w-5 h-5" />
        </button>
      </div>
    </div>
  );
}
