"use client";

export interface DownloadResult {
  ok: boolean;
  fileName?: string;
  error?: string;
}

function parseFilenameFromHeader(
  header: string | null,
  fallback: string
): string {
  if (!header) return fallback;
  const utf8Match = header.match(/filename\*=UTF-8''([^;\n]+)/i);
  if (utf8Match?.[1]) {
    try {
      return decodeURIComponent(utf8Match[1].trim());
    } catch {
      // fallback below
    }
  }
  const plainMatch = header.match(/filename="?([^";\n]+)"?/i);
  if (plainMatch?.[1]) {
    return plainMatch[1].trim();
  }
  return fallback;
}

function friendlyErrorForStatus(status: number, serverMessage?: string): string {
  if (status === 401) {
    return "Sesi Anda telah berakhir. Silakan masuk (login) kembali.";
  }
  if (status === 403) {
    return "Anda tidak memiliki izin untuk mengunduh berkas ini.";
  }
  if (status === 404) {
    return "Data atau dokumen tidak ditemukan.";
  }
  if (serverMessage && serverMessage.length < 180) {
    return serverMessage;
  }
  return "Dokumen gagal disiapkan saat ini. Silakan coba beberapa saat lagi.";
}

/**
 * Mengunduh berkas dari API secara aman menggunakan fetch() + Blob.
 * Jika terjadi galat server (500/404/401) atau koneksi terputus,
 * pengguna TETAP berada di halaman dan menerima pesan ramah berbahasa Indonesia
 * (tidak pernah berpindah ke layar hitam JSON atau halaman Error 500 browser).
 */
export async function downloadFileSafely(
  url: string,
  fallbackFileName = "dokumen-sipandu"
): Promise<DownloadResult> {
  try {
    const res = await fetch(url, {
      method: "GET",
      credentials: "same-origin",
    });

    if (!res.ok) {
      let serverMsg: string | undefined;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        try {
          const data = (await res.json()) as { error?: string };
          serverMsg = data?.error;
        } catch {
          // ignore parse error
        }
      }
      return {
        ok: false,
        error: friendlyErrorForStatus(res.status, serverMsg),
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return {
        ok: false,
        error: "Berkas yang diterima kosong. Silakan coba unduh ulang.",
      };
    }

    const fileName = parseFilenameFromHeader(
      res.headers.get("content-disposition"),
      fallbackFileName
    );

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    return { ok: true, fileName };
  } catch {
    return {
      ok: false,
      error:
        "Koneksi internet terputus atau server sedang sibuk. Periksa jaringan Anda lalu coba lagi.",
    };
  }
}

/**
 * Mengunduh berkas gabungan dari endpoint POST (mis. batch-pdf / batch-docx) secara aman.
 */
export async function downloadFileFromPostSafely(
  url: string,
  payload: Record<string, unknown>,
  fallbackFileName = "rekap-lhp-sipandu"
): Promise<DownloadResult> {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
      credentials: "same-origin",
    });

    if (!res.ok) {
      let serverMsg: string | undefined;
      const contentType = res.headers.get("content-type") || "";
      if (contentType.includes("application/json")) {
        try {
          const data = (await res.json()) as { error?: string };
          serverMsg = data?.error;
        } catch {
          // ignore
        }
      }
      return {
        ok: false,
        error: friendlyErrorForStatus(res.status, serverMsg),
      };
    }

    const blob = await res.blob();
    if (!blob || blob.size === 0) {
      return {
        ok: false,
        error: "Berkas gabungan yang diterima kosong. Silakan coba lagi.",
      };
    }

    const fileName = parseFilenameFromHeader(
      res.headers.get("content-disposition"),
      fallbackFileName
    );

    const objectUrl = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = objectUrl;
    link.download = fileName;
    document.body.appendChild(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 1500);

    return { ok: true, fileName };
  } catch {
    return {
      ok: false,
      error:
        "Koneksi internet terputus atau server sedang sibuk. Periksa jaringan Anda lalu coba lagi.",
    };
  }
}
