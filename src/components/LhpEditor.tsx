"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertTriangle,
  ArrowLeft,
  Camera,
  CheckCircle2,
  Download,
  ExternalLink,
  ImagePlus,
  Loader2,
  MapPin,
  Save,
  ShieldAlert,
  Trash2,
  PenTool,
} from "lucide-react";
import {
  getLiveBrowserGps,
  processPhotoBeforeUpload,
  type ExtractedPhotoPayload,
} from "@/lib/photo-client";
import { formatIndonesianDateTime, getTodayWib } from "@/lib/utils";

interface TeamOption {
  id: string;
  code: string;
  name: string;
  defaultPerihal: string;
  color: string;
}

interface SavedPhoto {
  id: string;
  imageUrl: string;
  caption: string | null;
  source: "LIVE_CAMERA" | "UPLOAD";
  latitude: number | null;
  longitude: number | null;
  accuracyMeters: number | null;
  capturedAt: string | null;
  exifDevice: string | null;
  gpsStatus: "VERIFIED" | "DATE_MISMATCH" | "NO_GPS";
}

interface PendingPhoto extends ExtractedPhotoPayload {
  tempId: string;
  previewUrl: string;
  caption: string;
}

interface InitialLhp {
  id: string;
  userId: string;
  userName?: string;
  teamId: string;
  taskDate: string;
  destination: string;
  perihal: string;
  reportContent: string;
  status: "DRAFT" | "FINAL";
  photos: SavedPhoto[];
}

export function LhpEditor({
  initialLhp,
  defaultDate,
  defaultTeamId,
  readOnly = false,
}: {
  initialLhp?: InitialLhp;
  defaultDate?: string;
  defaultTeamId?: string;
  readOnly?: boolean;
}) {
  const router = useRouter();
  const isEditing = Boolean(initialLhp);

  const [teams, setTeams] = useState<TeamOption[]>([]);
  const [hasSignature, setHasSignature] = useState<boolean>(true);
  const [teamId, setTeamId] = useState(
    initialLhp?.teamId || defaultTeamId || ""
  );
  const [taskDate, setTaskDate] = useState(
    initialLhp?.taskDate || defaultDate || getTodayWib()
  );
  const [destination, setDestination] = useState(
    initialLhp?.destination || ""
  );
  const [perihal, setPerihal] = useState(initialLhp?.perihal || "");
  const [reportContent, setReportContent] = useState(
    initialLhp?.reportContent || ""
  );
  const [status, setStatus] = useState<"DRAFT" | "FINAL">(
    initialLhp?.status || "DRAFT"
  );
  const [savedPhotos, setSavedPhotos] = useState<SavedPhoto[]>(
    initialLhp?.photos || []
  );
  const [pendingPhotos, setPendingPhotos] = useState<PendingPhoto[]>([]);

  const [dateWarning, setDateWarning] = useState<{
    allowed: boolean;
    reason?: string;
    existingLhpId?: string;
  } | null>(null);

  const [processingPhoto, setProcessingPhoto] = useState(false);
  const [gpsStatusText, setGpsStatusText] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  // Load teams & signature status
  useEffect(() => {
    Promise.all([
      fetch("/api/auth/me").then((r) => r.json()),
      fetch("/api/admin/teams").then((r) => r.json()),
    ]).then(([meData, teamsData]) => {
      const user = meData.user;
      if (user) {
        setHasSignature(Boolean(user.signatureUrl));
      }
      // Gunakan tim milik user jika ada, atau semua tim aktif sebagai fallback
      const allActiveTeams: TeamOption[] = (teamsData.teams || []).filter(
        (t: TeamOption & { isActive?: boolean }) => t.isActive !== false
      );
      const userTeamIds = new Set(
        (user?.teams || []).map((t: { teamId: string }) => t.teamId)
      );
      const preferredTeams =
        userTeamIds.size > 0
          ? allActiveTeams.filter((t) => userTeamIds.has(t.id))
          : allActiveTeams;

      setTeams(preferredTeams.length > 0 ? preferredTeams : allActiveTeams);

      if (!initialLhp) {
        const initialSelected =
          (defaultTeamId &&
            allActiveTeams.find((t) => t.id === defaultTeamId)) ||
          preferredTeams[0] ||
          allActiveTeams[0];
        if (initialSelected) {
          setTeamId(initialSelected.id);
          setPerihal((prev) => prev || initialSelected.defaultPerihal);
        }
      }
    });
  }, [initialLhp, defaultTeamId]);

  // Live validasi tanggal terhadap aturan 1 hari = 1 LHP & blokir Admin
  useEffect(() => {
    if (readOnly || !taskDate) return;
    const params = new URLSearchParams({ date: taskDate });
    if (teamId) params.set("teamId", teamId);
    if (initialLhp?.id) params.set("excludeLhpId", initialLhp.id);

    const timer = setTimeout(() => {
      fetch(`/api/calendar/check?${params.toString()}`)
        .then((r) => r.json())
        .then((res) => setDateWarning(res))
        .catch(() => {});
    }, 200);

    return () => clearTimeout(timer);
  }, [taskDate, teamId, initialLhp?.id, readOnly]);

  function handleTeamChange(newTeamId: string) {
    setTeamId(newTeamId);
    const chosen = teams.find((t) => t.id === newTeamId);
    if (chosen && !isEditing) {
      setPerihal(chosen.defaultPerihal);
    }
  }

  async function uploadPhotoToServer(
    lhpId: string,
    payload: ExtractedPhotoPayload,
    caption: string
  ): Promise<SavedPhoto | null> {
    const fd = new FormData();
    fd.append("file", payload.file);
    fd.append("source", payload.source);
    fd.append("caption", caption);
    if (payload.latitude !== null) fd.append("latitude", String(payload.latitude));
    if (payload.longitude !== null)
      fd.append("longitude", String(payload.longitude));
    if (payload.accuracyMeters !== null)
      fd.append("accuracyMeters", String(payload.accuracyMeters));
    if (payload.capturedAt) fd.append("capturedAt", payload.capturedAt);
    if (payload.exifDevice) fd.append("exifDevice", payload.exifDevice);

    const res = await fetch(`/api/lhps/${lhpId}/photos`, {
      method: "POST",
      body: fd,
    });
    if (!res.ok) {
      const d = await res.json();
      throw new Error(d.error || "Gagal mengunggah foto");
    }
    const d = await res.json();
    return d.photo;
  }

  async function handleFilesSelected(
    files: FileList | null,
    source: "LIVE_CAMERA" | "UPLOAD"
  ) {
    if (!files || files.length === 0) return;
    setProcessingPhoto(true);
    setError("");

    try {
      let liveGps: {
        latitude: number;
        longitude: number;
        accuracyMeters: number;
      } | null = null;

      if (source === "LIVE_CAMERA") {
        setGpsStatusText("Mengambil koordinat GPS HP Anda...");
        liveGps = await getLiveBrowserGps();
      }

      for (const rawFile of Array.from(files)) {
        setGpsStatusText(
          `Membaca metadata EXIF & mengompres ${rawFile.name}...`
        );
        const processed = await processPhotoBeforeUpload(
          rawFile,
          source,
          liveGps
        );

        if (initialLhp?.id) {
          const uploaded = await uploadPhotoToServer(
            initialLhp.id,
            processed,
            ""
          );
          if (uploaded) {
            setSavedPhotos((prev) => [...prev, uploaded]);
          }
        } else {
          setPendingPhotos((prev) => [
            ...prev,
            {
              ...processed,
              tempId: `${Date.now()}-${Math.random()}`,
              previewUrl: URL.createObjectURL(processed.file),
              caption: "",
            },
          ]);
        }
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memproses foto"
      );
    } finally {
      setProcessingPhoto(false);
      setGpsStatusText("");
    }
  }

  async function handleDeleteSavedPhoto(photoId: string) {
    if (!initialLhp?.id) return;
    const res = await fetch(
      `/api/lhps/${initialLhp.id}/photos/${photoId}`,
      { method: "DELETE" }
    );
    if (res.ok) {
      setSavedPhotos((prev) => prev.filter((p) => p.id !== photoId));
    }
  }

  function handleRemovePendingPhoto(tempId: string) {
    setPendingPhotos((prev) => {
      const target = prev.find((p) => p.tempId === tempId);
      if (target) URL.revokeObjectURL(target.previewUrl);
      return prev.filter((p) => p.tempId !== tempId);
    });
  }

  async function handleSubmit(targetStatus: "DRAFT" | "FINAL") {
    setError("");
    setNotice("");

    if (!teamId) {
      setError("Pilih Tim / Kegiatan terlebih dahulu.");
      return;
    }
    if (!destination.trim()) {
      setError("Tujuan perjalanan dinas wajib diisi.");
      return;
    }
    if (dateWarning && !dateWarning.allowed) {
      setError(dateWarning.reason || "Tanggal ini tidak dapat digunakan.");
      return;
    }

    setSaving(true);
    try {
      let lhpId = initialLhp?.id;

      if (!lhpId) {
        const res = await fetch("/api/lhps", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamId,
            taskDate,
            destination,
            perihal,
            reportContent,
            status: targetStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Gagal menyimpan LHP");
          setSaving(false);
          return;
        }
        lhpId = data.lhp.id;

        // Upload semua foto yang dijepret/dipilih sebelumnya
        for (const pending of pendingPhotos) {
          await uploadPhotoToServer(lhpId!, pending, pending.caption);
        }

        router.push(`/lhp/${lhpId}`);
        router.refresh();
        return;
      } else {
        const res = await fetch(`/api/lhps/${lhpId}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            teamId,
            taskDate,
            destination,
            perihal,
            reportContent,
            status: targetStatus,
          }),
        });
        const data = await res.json();
        if (!res.ok) {
          setError(data.error || "Gagal memperbarui LHP");
          setSaving(false);
          return;
        }
        setStatus(targetStatus);
        setNotice(
          targetStatus === "FINAL"
            ? "LHP berhasil difinalisasi! Silakan unduh DOCX atau PDF."
            : "Draft LHP tersimpan."
        );
        router.refresh();
      }
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat menyimpan"
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <Link
            href={readOnly ? "/monitoring" : "/dashboard"}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 hover:text-sky-700 mb-1"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Kembali
          </Link>
          <h1 className="text-2xl font-bold text-slate-900">
            {readOnly
              ? `Detail LHP — ${initialLhp?.userName || ""}`
              : isEditing
                ? "Edit Laporan Hasil Perjalanan"
                : "Buat LHP Baru"}
          </h1>
        </div>

        {isEditing && initialLhp && (
          <div className="flex items-center gap-2">
            <a
              href={`/api/lhps/${initialLhp.id}/docx`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-sky-50 border border-sky-200 hover:bg-sky-100 text-sky-800 text-xs font-bold transition"
            >
              <Download className="w-4 h-4" />
              Unduh DOCX
            </a>
            <a
              href={`/api/lhps/${initialLhp.id}/pdf`}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-rose-50 border border-rose-200 hover:bg-rose-100 text-rose-800 text-xs font-bold transition"
            >
              <Download className="w-4 h-4" />
              Unduh PDF
            </a>
          </div>
        )}
      </div>

      {!readOnly && !hasSignature && (
        <div className="rounded-xl bg-amber-50 border border-amber-200 px-4 py-3 text-xs text-amber-900 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <PenTool className="w-4 h-4 shrink-0 text-amber-700" />
            <span>
              Anda belum menyimpan tanda tangan digital. Kotak tanda tangan di
              DOCX/PDF akan kosong sampai Anda menyimpannya di halaman Profil.
            </span>
          </div>
          <Link
            href="/profile"
            className="font-bold underline shrink-0 text-amber-900"
          >
            Atur TTD Sekarang
          </Link>
        </div>
      )}

      {notice && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" /> {notice}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Main Form */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5">
        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tim / Nama Kegiatan *
            </label>
            <select
              value={teamId}
              disabled={readOnly}
              onChange={(e) => handleTeamChange(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm bg-white disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
            >
              <option value="">-- Pilih Tim Kegiatan --</option>
              {teams.map((t) => (
                <option key={t.id} value={t.id}>
                  [{t.code}] {t.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              Tanggal Tugas * (Maks 1 LHP / Hari)
            </label>
            <input
              type="date"
              value={taskDate}
              disabled={readOnly}
              onChange={(e) => setTaskDate(e.target.value)}
              className={`w-full rounded-xl border px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:outline-none focus:ring-2 ${
                dateWarning && !dateWarning.allowed
                  ? "border-red-400 bg-red-50 focus:ring-red-500"
                  : "border-slate-300 focus:ring-sky-600"
              }`}
            />
          </div>
        </div>

        {/* Live Calendar Conflict Warning */}
        {dateWarning && !dateWarning.allowed && (
          <div className="rounded-xl bg-rose-50 border border-rose-200 p-3.5 flex items-start gap-2.5 text-xs text-rose-800">
            <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
            <div>
              <div className="font-bold">Tanggal Tidak Dapat Digunakan</div>
              <p className="mt-0.5">{dateWarning.reason}</p>
              {dateWarning.existingLhpId && (
                <Link
                  href={`/lhp/${dateWarning.existingLhpId}`}
                  className="inline-block mt-1 font-bold underline"
                >
                  Buka LHP yang sudah ada di tanggal ini →
                </Link>
              )}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Tujuan *
          </label>
          <input
            type="text"
            value={destination}
            disabled={readOnly}
            onChange={(e) => setDestination(e.target.value)}
            placeholder="Contoh: Kecamatan Cikelet / Desa Sukamaju"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Perihal *
          </label>
          <input
            type="text"
            value={perihal}
            disabled={readOnly}
            onChange={(e) => setPerihal(e.target.value)}
            placeholder="Melaksanakan Perjalanan Dinas Pelaksanaan Lapangan..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">
            Laporan Kegiatan
          </label>
          <textarea
            rows={7}
            value={reportContent}
            disabled={readOnly}
            onChange={(e) => setReportContent(e.target.value)}
            placeholder="Ceritakan kronologi kegiatan lapangan Anda di sini. Jika sedang di lapangan, Anda bisa mengisi poin singkat dulu, simpan sebagai Draft, lalu lengkapi di laptop..."
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm leading-relaxed disabled:bg-slate-100 focus:ring-2 focus:ring-sky-600 focus:outline-none"
          />
        </div>
      </div>

      {/* Photo Documentation & Geolocation Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div>
          <h2 className="font-bold text-slate-900">
            Foto Dokumentasi &amp; Geolokasi
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Gunakan <strong>Ambil Foto Langsung</strong> saat di lokasi untuk
            mengunci koordinat GPS HP secara otomatis. Foto akan dikompres
            otomatis setelah metadata EXIF dibaca.
          </p>
        </div>

        {!readOnly && (
          <div className="grid sm:grid-cols-2 gap-3">
            <label className="flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl bg-sky-700 hover:bg-sky-800 text-white text-sm font-semibold cursor-pointer shadow-xs transition">
              <Camera className="w-5 h-5" />
              <span>Ambil Foto Langsung (Kamera + GPS)</span>
              <input
                type="file"
                accept="image/*"
                capture="environment"
                className="hidden"
                disabled={processingPhoto}
                onChange={(e) => {
                  handleFilesSelected(e.target.files, "LIVE_CAMERA");
                  e.target.value = "";
                }}
              />
            </label>

            <label className="flex items-center justify-center gap-2.5 px-4 py-3.5 rounded-xl border-2 border-dashed border-slate-300 hover:border-sky-500 hover:bg-sky-50/50 text-slate-700 text-sm font-semibold cursor-pointer transition">
              <ImagePlus className="w-5 h-5 text-sky-700" />
              <span>Upload dari Galeri / File (Auto-EXIF)</span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                disabled={processingPhoto}
                onChange={(e) => {
                  handleFilesSelected(e.target.files, "UPLOAD");
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        )}

        {processingPhoto && (
          <div className="flex items-center gap-2 text-xs font-medium text-sky-700 bg-sky-50 border border-sky-200 rounded-xl px-3.5 py-2.5">
            <Loader2 className="w-4 h-4 animate-spin" />
            {gpsStatusText || "Memproses foto..."}
          </div>
        )}

        {/* Saved Photos Grid */}
        {(savedPhotos.length > 0 || pendingPhotos.length > 0) && (
          <div className="grid sm:grid-cols-2 gap-4 pt-2">
            {savedPhotos.map((photo) => (
              <div
                key={photo.id}
                className="rounded-xl border border-slate-200 overflow-hidden bg-slate-50 flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={photo.imageUrl}
                    alt={photo.caption || "Foto LHP"}
                    className="w-full h-full object-cover"
                  />
                  {!readOnly && (
                    <button
                      type="button"
                      onClick={() => handleDeleteSavedPhoto(photo.id)}
                      className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                      title="Hapus foto"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
                <div className="p-3 space-y-1.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    {photo.gpsStatus === "VERIFIED" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-emerald-100 text-emerald-800">
                        <MapPin className="w-3 h-3" /> GPS Terverifikasi
                      </span>
                    ) : photo.gpsStatus === "DATE_MISMATCH" ? (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-amber-100 text-amber-800">
                        <AlertTriangle className="w-3 h-3" /> Tanggal Foto Beda
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full font-semibold bg-slate-200 text-slate-700">
                        Tanpa Metadata GPS
                      </span>
                    )}
                    <span className="text-[10px] font-semibold uppercase text-slate-400">
                      {photo.source === "LIVE_CAMERA"
                        ? "Kamera Live"
                        : "Upload Galeri"}
                    </span>
                  </div>

                  {photo.latitude !== null && photo.longitude !== null && (
                    <a
                      href={`https://www.google.com/maps?q=${photo.latitude},${photo.longitude}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-sky-700 hover:underline font-mono text-[11px]"
                    >
                      {photo.latitude.toFixed(6)}, {photo.longitude.toFixed(6)}
                      <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <div className="text-[11px] text-slate-500">
                    Waktu foto: {formatIndonesianDateTime(photo.capturedAt)}
                    {photo.exifDevice ? ` · ${photo.exifDevice}` : ""}
                  </div>
                </div>
              </div>
            ))}

            {pendingPhotos.map((p) => (
              <div
                key={p.tempId}
                className="rounded-xl border-2 border-sky-200 overflow-hidden bg-sky-50/40 flex flex-col"
              >
                <div className="relative h-48 bg-slate-200">
                  <img
                    src={p.previewUrl}
                    alt="Preview foto baru"
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    onClick={() => handleRemovePendingPhoto(p.tempId)}
                    className="absolute top-2 right-2 p-1.5 rounded-lg bg-slate-900/75 hover:bg-red-600 text-white cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                  <span className="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-slate-900/75 text-white text-[10px]">
                    {p.originalSizeKb}KB → {p.compressedSizeKb}KB
                  </span>
                </div>
                <div className="p-3 space-y-1 text-xs">
                  <div className="font-semibold text-sky-900">
                    {p.latitude !== null
                      ? `GPS Terdeteksi (${p.latitude.toFixed(5)}, ${p.longitude?.toFixed(5)})`
                      : "Tanpa Metadata GPS (tetap bisa diunggah)"}
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Siap diunggah saat Anda klik Simpan.
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Action Buttons */}
      {!readOnly && (
        <div className="flex flex-wrap items-center justify-end gap-3 pt-2">
          <button
            type="button"
            disabled={saving || (dateWarning !== null && !dateWarning.allowed)}
            onClick={() => handleSubmit("DRAFT")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 disabled:opacity-50 text-slate-800 text-sm font-semibold cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Save className="w-4 h-4" />
            )}
            Simpan sebagai Draft
          </button>

          <button
            type="button"
            disabled={saving || (dateWarning !== null && !dateWarning.allowed)}
            onClick={() => handleSubmit("FINAL")}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm cursor-pointer"
          >
            {saving ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <CheckCircle2 className="w-4 h-4" />
            )}
            {status === "FINAL" ? "Perbarui LHP Final" : "Simpan & Finalisasi"}
          </button>
        </div>
      )}
    </div>
  );
}
