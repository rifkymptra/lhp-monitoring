"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Check,
  Eraser,
  Loader2,
  PenTool,
  Save,
  Upload,
  Lock,
} from "lucide-react";
import { useCurrentUser } from "@/components/AppShell";
import { useToast } from "@/components/ToastProvider";

/**
 * Konversi gambar tanda tangan (PNG/JPG/WebP) ke PNG asli via Canvas (mempertahankan transparansi)
 * agar 100% terjamin tampil rapi di dokumen PDF maupun Word (.docx).
 */
async function convertSignatureToPngBlob(file: Blob): Promise<Blob> {
  return new Promise((resolve) => {
    const img = new Image();
    const objUrl = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(objUrl);
      const maxDim = 900;
      let { width, height } = img;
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
      canvas.width = Math.max(1, width);
      canvas.height = Math.max(1, height);
      const ctx = canvas.getContext("2d");
      if (!ctx) {
        resolve(file);
        return;
      }
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      canvas.toBlob((blob) => resolve(blob || file), "image/png");
    };
    img.onerror = () => {
      URL.revokeObjectURL(objUrl);
      resolve(file);
    };
    img.src = objUrl;
  });
}

interface UserProfile {
  id: string;
  username: string;
  name: string;
  nip: string | null;
  jabatan: string | null;
  role: string;
  signatureUrl: string | null;
  teams: Array<{
    teamId: string;
    code: string;
    name: string;
    teamRole: string;
  }>;
}

export default function ProfilePage() {
  const router = useRouter();
  const toast = useToast();
  const shellUser = useCurrentUser();

  const [user, setUser] = useState<UserProfile | null>(shellUser);
  const [name, setName] = useState(shellUser?.name || "");
  const [nip, setNip] = useState(shellUser?.nip || "");
  const [jabatan, setJabatan] = useState(shellUser?.jabatan || "");
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [saving, setSaving] = useState(false);
  const [uploadingSig, setUploadingSig] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");

  // Signature draw canvas
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef(false);
  const [hasDrawn, setHasDrawn] = useState(false);

  useEffect(() => {
    if (shellUser) {
      setUser(shellUser);
      setName(shellUser.name || "");
      setNip(shellUser.nip || "");
      setJabatan(shellUser.jabatan || "");
      return;
    }
    fetch("/api/auth/me")
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.user) {
          setUser(d.user);
          setName(d.user.name || "");
          setNip(d.user.nip || "");
          setJabatan(d.user.jabatan || "");
        } else {
          setError("Gagal memuat data profil. Muat ulang halaman.");
        }
      })
      .catch(() => {
        setError("Koneksi terputus saat memuat profil.");
      });
  }, [shellUser]);

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setMessage("");
    setError("");
    setSaving(true);
    try {
      const res = await fetch("/api/profile", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          nip,
          jabatan,
          ...(newPassword ? { currentPassword, newPassword } : {}),
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal menyimpan profil";
        setError(msg);
        toast.error("Gagal menyimpan profil", msg);
      } else {
        const changedPw = Boolean(newPassword);
        setMessage("Profil berhasil disimpan.");
        toast.success(
          changedPw ? "Profil & password diperbarui!" : "Profil berhasil disimpan!",
          changedPw
            ? "Sesi di perangkat lain otomatis dikeluarkan demi keamanan."
            : "Perubahan data profil sudah aktif."
        );
        setCurrentPassword("");
        setNewPassword("");
        // Segarkan AppShell CurrentUserContext agar nama/profil langsung berubah di seluruh aplikasi
        router.refresh();
      }
    } catch {
      const msg = "Gagal terhubung ke server. Periksa koneksi internet Anda.";
      setError(msg);
      toast.error("Gagal menyimpan profil", msg);
    } finally {
      setSaving(false);
    }
  }

  async function uploadSignatureBlob(blob: Blob, fileName: string) {
    setUploadingSig(true);
    setError("");
    setMessage("");
    try {
      const pngBlob = await convertSignatureToPngBlob(blob);
      const baseName = fileName.replace(/\.[^.]+$/, "") || "ttd-digital";
      const fd = new FormData();
      fd.append("file", new File([pngBlob], `${baseName}.png`, { type: "image/png" }));
      const res = await fetch("/api/profile/signature", {
        method: "POST",
        body: fd,
      });
      const data = await res.json();
      if (!res.ok) {
        const msg = data.error || "Gagal mengunggah tanda tangan";
        setError(msg);
        toast.error("Gagal mengunggah tanda tangan", msg);
      } else {
        setUser((prev) =>
          prev ? { ...prev, signatureUrl: data.signatureUrl } : prev
        );
        setMessage(
          "Tanda tangan digital tersimpan! Akan otomatis ditempel di DOCX & PDF LHP."
        );
        toast.success(
          "Tanda tangan digital tersimpan!",
          "Akan otomatis tercetak pada dokumen Word & PDF LHP."
        );
        clearCanvas();
        // Segarkan AppShell CurrentUserContext agar status TTD di Beranda & Editor LHP langsung terbarui
        router.refresh();
      }
    } catch {
      const msg = "Gagal terhubung ke server saat mengunggah tanda tangan.";
      setError(msg);
      toast.error("Gagal mengunggah tanda tangan", msg);
    } finally {
      setUploadingSig(false);
    }
  }

  function getPoint(
    e: React.PointerEvent<HTMLCanvasElement>,
    canvas: HTMLCanvasElement
  ) {
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  }

  function startDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.setPointerCapture(e.pointerId);
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e, canvas);
    ctx.strokeStyle = "#0f172a";
    ctx.lineWidth = 3;
    ctx.lineCap = "round";
    ctx.lineJoin = "round";
    ctx.beginPath();
    ctx.moveTo(pt.x, pt.y);
    drawingRef.current = true;
    setHasDrawn(true);
  }

  function moveDraw(e: React.PointerEvent<HTMLCanvasElement>) {
    if (!drawingRef.current) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const pt = getPoint(e, canvas);
    ctx.lineTo(pt.x, pt.y);
    ctx.stroke();
  }

  function endDraw() {
    drawingRef.current = false;
  }

  function clearCanvas() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    ctx?.clearRect(0, 0, canvas.width, canvas.height);
    setHasDrawn(false);
  }

  function saveDrawnSignature() {
    const canvas = canvasRef.current;
    if (!canvas || !hasDrawn) return;
    canvas.toBlob((blob) => {
      if (blob) uploadSignatureBlob(blob, "ttd-digital.png");
    }, "image/png");
  }

  if (!user) {
    return (
      <div className="py-16 flex justify-center text-slate-400">
        <Loader2 className="w-6 h-6 animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">
          Profil &amp; Tanda Tangan Digital
        </h1>
        <p className="text-sm text-slate-500 mt-0.5">
          Nama &amp; tanda tangan di halaman ini akan otomatis masuk ke dokumen
          LHP yang Anda generate.
        </p>
      </div>

      {message && (
        <div className="rounded-xl bg-emerald-50 border border-emerald-200 px-4 py-3 text-sm text-emerald-800 flex items-center gap-2">
          <Check className="w-4 h-4 shrink-0" /> {message}
        </div>
      )}
      {error && (
        <div className="rounded-xl bg-red-50 border border-red-200 px-4 py-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Signature Section */}
      <div className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-4">
        <div className="flex items-center gap-2">
          <PenTool className="w-5 h-5 text-sky-700" />
          <h2 className="font-bold text-slate-900">Tanda Tangan Digital</h2>
        </div>

        {user.signatureUrl && (
          <div className="p-4 rounded-xl bg-slate-50 border border-slate-200 flex flex-col sm:flex-row items-center gap-4">
            <img
              src={user.signatureUrl}
              alt="Tanda Tangan Aktif"
              className="h-20 object-contain bg-white px-4 py-2 rounded-lg border border-slate-200"
            />
            <div className="text-xs text-slate-600">
              <div className="font-semibold text-emerald-700">
                Tanda tangan aktif tersimpan
              </div>
              <p className="mt-0.5">
                Anda dapat menggantinya dengan menggambar ulang di bawah atau
                mengunggah file PNG transparan.
              </p>
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-semibold text-slate-600 mb-2">
            Coret Langsung Tanda Tangan Anda (Layar Sentuh / Mouse):
          </label>
          <canvas
            ref={canvasRef}
            width={520}
            height={170}
            role="img"
            aria-label="Kanvas Tanda Tangan Digital"
            onPointerDown={startDraw}
            onPointerMove={moveDraw}
            onPointerUp={endDraw}
            onPointerLeave={endDraw}
            className="w-full max-w-lg h-40 rounded-xl border-2 border-dashed border-slate-300 bg-white touch-none cursor-crosshair"
          />
          <div className="flex flex-wrap items-center gap-2.5 mt-3">
            <button
              type="button"
              onClick={saveDrawnSignature}
              disabled={!hasDrawn || uploadingSig}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-50 text-white text-xs font-semibold cursor-pointer"
            >
              {uploadingSig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              Simpan Coretan TTD
            </button>
            <button
              type="button"
              onClick={clearCanvas}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 text-xs font-medium text-slate-600 hover:bg-slate-50 cursor-pointer"
            >
              <Eraser className="w-3.5 h-3.5" /> Bersihkan
            </button>
            <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-sky-200 bg-sky-50 text-xs font-semibold text-sky-800 hover:bg-sky-100 cursor-pointer">
              <Upload className="w-3.5 h-3.5" />
              Atau Upload Gambar TTD
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (file) uploadSignatureBlob(file, file.name);
                  e.target.value = "";
                }}
              />
            </label>
          </div>
        </div>
      </div>

      {/* Identity & Password Form */}
      <form
        onSubmit={handleSaveProfile}
        className="bg-white rounded-2xl border border-slate-200 p-5 sm:p-6 shadow-xs space-y-5"
      >
        <h2 className="font-bold text-slate-900">Informasi Pegawai</h2>

        <div className="grid sm:grid-cols-2 gap-4">
          <div>
            <label
              htmlFor="profile-username"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Username
            </label>
            <input
              id="profile-username"
              name="username"
              type="text"
              value={user.username}
              disabled
              className="w-full rounded-xl border border-slate-200 bg-slate-100 px-3.5 py-2.5 text-sm text-slate-500"
            />
          </div>
          <div>
            <label
              htmlFor="profile-name"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Nama Lengkap (Tampil di LHP)
            </label>
            <input
              id="profile-name"
              name="name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="profile-nip"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              NIP (Opsional)
            </label>
            <input
              id="profile-nip"
              name="nip"
              type="text"
              value={nip}
              onChange={(e) => setNip(e.target.value)}
              placeholder="199xxxxxxxxxxxxxxx"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
            />
          </div>
          <div>
            <label
              htmlFor="profile-jabatan"
              className="block text-xs font-semibold text-slate-600 mb-1"
            >
              Jabatan (Opsional)
            </label>
            <input
              id="profile-jabatan"
              name="jabatan"
              type="text"
              value={jabatan}
              onChange={(e) => setJabatan(e.target.value)}
              placeholder="Statistisi Ahli Pertama"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
            />
          </div>
        </div>

        {/* Tim yang diikuti */}
        <div>
          <div className="text-xs font-semibold text-slate-600 mb-2">
            Keanggotaan Tim / Kegiatan
          </div>
          {user.teams.length === 0 ? (
            <p className="text-xs text-slate-400">
              Belum tergabung dalam tim. Hubungi Admin untuk ditambahkan ke tim.
            </p>
          ) : (
            <div className="flex flex-wrap gap-2">
              {user.teams.map((t) => (
                <span
                  key={t.teamId}
                  className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-700 border border-slate-200"
                >
                  {t.code} — {t.name}
                  {t.teamRole === "LEADER" && (
                    <span className="text-[10px] bg-sky-700 text-white px-1.5 py-0.5 rounded-full">
                      Ketua
                    </span>
                  )}
                </span>
              ))}
            </div>
          )}
        </div>

        <hr className="border-slate-100" />

        <div className="space-y-3">
          <div className="flex items-center gap-2 text-sm font-bold text-slate-800">
            <Lock className="w-4 h-4 text-slate-500" /> Ganti Password (Opsional)
          </div>
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label
                htmlFor="profile-current-password"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Password Saat Ini
              </label>
              <input
                id="profile-current-password"
                name="currentPassword"
                type="password"
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Isi jika ingin mengganti password"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
              />
            </div>
            <div>
              <label
                htmlFor="profile-new-password"
                className="block text-xs font-semibold text-slate-600 mb-1"
              >
                Password Baru
              </label>
              <input
                id="profile-new-password"
                name="newPassword"
                type="password"
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimal 5 karakter"
                className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:ring-2 focus:ring-sky-600 focus:outline-none"
              />
            </div>
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-sky-700 hover:bg-sky-800 disabled:opacity-60 text-white text-sm font-semibold cursor-pointer"
        >
          {saving ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Save className="w-4 h-4" />
          )}
          Simpan Perubahan
        </button>
      </form>
    </div>
  );
}
