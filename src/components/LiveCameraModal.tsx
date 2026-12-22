"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import {
  Camera,
  Loader2,
  LocateFixed,
  MapPin,
  RefreshCw,
  WifiOff,
  X,
  AlertTriangle,
} from "lucide-react";
import type { ExtractedPhotoPayload, LiveGpsResult } from "@/lib/photo-client";
import {
  getGpsAccuracyTier,
  MAX_ACCURATE_GPS_METERS,
} from "@/lib/photo-stamp";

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
  const bestAccuracyRef = useRef<number | null>(null);

  const [facingMode, setFacingMode] = useState<"environment" | "user">(
    "environment"
  );
  const [cameraError, setCameraError] = useState("");
  const [cameraReady, setCameraReady] = useState(false);
  const [capturing, setCapturing] = useState(false);
  const [gpsCycle, setGpsCycle] = useState(0);
  const [isOffline, setIsOffline] = useState(false);

  const [gps, setGps] = useState<LiveGpsResult>({
    latitude: null,
    longitude: null,
    accuracyMeters: null,
  });

  useEffect(() => {
    if (typeof window === "undefined") return;
    const syncOnline = () => setIsOffline(!navigator.onLine);
    syncOnline();
    window.addEventListener("online", syncOnline);
    window.addEventListener("offline", syncOnline);
    return () => {
      window.removeEventListener("online", syncOnline);
      window.removeEventListener("offline", syncOnline);
    };
  }, []);

  const handleRefreshGps = useCallback(() => {
    bestAccuracyRef.current = null;
    setGps({
      latitude: null,
      longitude: null,
      accuracyMeters: null,
      error: undefined,
    });
    setGpsCycle((c) => c + 1);
  }, []);

  // 1. Jalankan kamera live saat modal terbuka
  useEffect(() => {
    if (!open) return;

    let cancelled = false;
    setCameraError("");
    setCameraReady(false);

    async function startCamera() {
      if (!window.isSecureContext) {
        setCameraError(
          "Kamera langsung membutuhkan koneksi HTTPS. Gunakan tombol Kamera Bawaan HP di bawah."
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

    return () => {
      cancelled = true;
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((t) => t.stop());
        streamRef.current = null;
      }
    };
  }, [open, facingMode]);

  // 2. Pantau GPS presisi tinggi tanpa cache basi (maximumAge: 0) & pilih bacaan paling akurat
  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    bestAccuracyRef.current = null;

    if (!window.isSecureContext) {
      setGps({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: "GPS butuh koneksi HTTPS",
      });
      return;
    }

    if (!navigator.geolocation) {
      setGps({
        latitude: null,
        longitude: null,
        accuracyMeters: null,
        error: "Browser tidak mendukung GPS",
      });
      return;
    }

    const watchId = navigator.geolocation.watchPosition(
      (pos) => {
        if (cancelled) return;
        const acc = Math.round(pos.coords.accuracy);
        const prevBest = bestAccuracyRef.current;

        // Terima bacaan pertama, atau bacaan yang lebih akurat, atau bacaan baru yang sudah cukup presisi (<= 80m)
        const shouldAccept =
          prevBest === null || acc <= prevBest || acc <= 80;

        if (shouldAccept) {
          bestAccuracyRef.current =
            prevBest === null ? acc : Math.min(prevBest, acc);
          setGps({
            latitude: pos.coords.latitude,
            longitude: pos.coords.longitude,
            accuracyMeters: acc,
            error: undefined,
          });
        }
      },
      (err) => {
        if (cancelled) return;
        let msg = "Gagal membaca GPS.";
        if (err.code === err.PERMISSION_DENIED) {
          msg = "Izin Lokasi ditolak browser.";
        } else if (err.code === err.POSITION_UNAVAILABLE) {
          msg = "Sinyal GPS belum ditemukan.";
        } else if (err.code === err.TIMEOUT) {
          msg = "Pencarian GPS lambat. Coba di ruang terbuka.";
        }
        setGps((prev) =>
          prev.latitude !== null ? prev : { ...prev, error: msg }
        );
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );

    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
    };
  }, [open, gpsCycle]);

  if (!open) return null;

  const accTier = getGpsAccuracyTier(gps.accuracyMeters);
  const hasGpsLock = gps.latitude !== null && gps.longitude !== null;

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

      let diagnostic: string | undefined;
      if (!hasGpsLock) {
        diagnostic =
          gps.error ||
          "GPS belum terkunci saat foto dijepret, sehingga hanya waktu foto yang dicetak di LHP.";
      } else if (
        gps.accuracyMeters !== null &&
        gps.accuracyMeters > MAX_ACCURATE_GPS_METERS
      ) {
        diagnostic = `Akurasi GPS saat memotret masih kasar (±${gps.accuracyMeters}m > ${MAX_ACCURATE_GPS_METERS}m). Untuk menghindari salah nama desa, LHP hanya akan mencetak jam & tanggal foto.`;
      }

      onCaptured({
        file,
        source: "LIVE_CAMERA",
        latitude: gps.latitude,
        longitude: gps.longitude,
        accuracyMeters: gps.accuracyMeters,
        capturedAt: new Date().toISOString(),
        exifDevice: isOffline
          ? "Kamera Live SIPANDU (Offline)"
          : "Kamera Live SIPANDU",
        originalSizeKb: sizeKb,
        compressedSizeKb: sizeKb,
        gpsDiagnostic: diagnostic,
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
          Kamera Lapangan
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-full bg-slate-800 hover:bg-slate-700 text-white cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>
      </div>

      {/* Live GPS Accuracy & Offline Status Bar */}
      <div className="px-4 py-2 bg-slate-900/95 border-b border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          {hasGpsLock ? (
            accTier === "good" ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/40 font-semibold">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                GPS Akurat (±{gps.accuracyMeters}m)
              </span>
            ) : accTier === "fair" ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-sky-500/20 text-sky-200 border border-sky-500/40 font-semibold">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                GPS Terkunci (±{gps.accuracyMeters}m)
              </span>
            ) : accTier === "weak" ? (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                GPS Agak Kasar (±{gps.accuracyMeters}m) · tunggu sebentar
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-rose-500/20 text-rose-200 border border-rose-500/40 font-semibold">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                GPS Kurang Akurat (±{gps.accuracyMeters}m) · geser ke area terbuka
              </span>
            )
          ) : gps.error ? (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 text-amber-200 border border-amber-500/40 font-medium">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {gps.error}
            </span>
          ) : (
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-slate-800 text-slate-300 border border-slate-700 font-medium">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-sky-400 shrink-0" />
              Mencari sinyal GPS...
            </span>
          )}

          {isOffline && (
            <span className="inline-flex items-center gap-1 px-2 py-1 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/40 text-[11px] font-semibold">
              <WifiOff className="w-3 h-3" />
              Offline (simpan di HP)
            </span>
          )}
        </div>

        <button
          type="button"
          onClick={handleRefreshGps}
          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-semibold cursor-pointer shrink-0"
          title="Kunci ulang GPS agar lebih akurat"
        >
          <LocateFixed className="w-3.5 h-3.5 text-sky-400" />
          Segarkan GPS
        </button>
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
