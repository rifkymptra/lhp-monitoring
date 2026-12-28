import { NextResponse } from "next/server";
import wilayahRaw from "@/data/garut-wilayah.json";
import { formatGarutDestination } from "@/lib/garut-kelurahan";

interface DesaEntry {
  k: string;
  n: string;
  s: Array<[string, string]>;
}

interface KecEntry {
  k: string;
  n: string;
  d: DesaEntry[];
}

const wilayah = wilayahRaw as unknown as KecEntry[];

function cleanToken(raw: string): string {
  return raw
    .toLowerCase()
    .replace(
      /\b(desa|kelurahan|kel\.?|kecamatan|kec\.?|kabupaten|kab\.?|garut)\b/gi,
      " "
    )
    .replace(/[.,()/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function normalizeExact(raw: string): string {
  return raw
    .toLowerCase()
    .replace(
      /^(desa|kelurahan|kel\.?|kecamatan|kec\.?|kabupaten|kab\.?)\s+/i,
      ""
    )
    .replace(/[.,()/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function hasWordMatch(haystack: string, needle: string): boolean {
  if (!needle) return false;
  const escaped = needle.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`(^|\\s)${escaped}(\\s|$)`, "i").test(haystack);
}

/**
 * Mencocokkan teks bebas lokasi (mis. "Desa Cintakarya, Kecamatan Samarang",
 * "Cintakarya, Samarang", atau "Samarang") terhadap master 42 Kecamatan & 442 Desa Garut.
 */
function matchGarutWilayahFromText(input: string): {
  kecCode: string;
  kecName: string;
  desaCode: string;
  desaName: string;
  formattedDestination: string;
} | null {
  const fullClean = cleanToken(input);
  if (fullClean.length < 3) return null;

  const segments = input
    .split(/[,;/]+/)
    .map((s) => normalizeExact(s))
    .filter(Boolean);

  // Urutkan kecamatan dari nama terpanjang agar "Tarogong Kidul" cocok lebih dulu daripada potongan pendek
  const sortedKec = [...wilayah].sort((a, b) => b.n.length - a.n.length);

  let matchedKec: KecEntry | undefined;
  for (const kec of sortedKec) {
    const kecNorm = normalizeExact(kec.n);
    if (
      segments.some((seg) => seg === kecNorm) ||
      hasWordMatch(fullClean, kecNorm)
    ) {
      matchedKec = kec;
      break;
    }
  }

  if (matchedKec) {
    const kecNorm = normalizeExact(matchedKec.n);
    const kecEscaped = kecNorm.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    // Hapus 1 kemunculan nama kecamatan agar input "Kecamatan Samarang" tidak keliru memilih "Desa Samarang"
    const remainingClean = fullClean
      .replace(new RegExp(`(^|\\s)${kecEscaped}(\\s|$)`, "i"), " ")
      .replace(/\s+/g, " ")
      .trim();

    let kecConsumed = false;
    const remainingSegments = segments.filter((seg) => {
      if (!kecConsumed && seg === kecNorm) {
        kecConsumed = true;
        return false;
      }
      return true;
    });

    const sortedDesa = [...matchedKec.d].sort((a, b) => b.n.length - a.n.length);
    let matchedDesa: DesaEntry | undefined;
    if (remainingClean) {
      for (const desa of sortedDesa) {
        const desaNorm = normalizeExact(desa.n);
        if (
          remainingSegments.some((seg) => seg === desaNorm) ||
          hasWordMatch(remainingClean, desaNorm)
        ) {
          matchedDesa = desa;
          break;
        }
      }
    }

    return {
      kecCode: matchedKec.k,
      kecName: matchedKec.n,
      desaCode: matchedDesa?.k || "",
      desaName: matchedDesa?.n || "",
      formattedDestination: formatGarutDestination(
        matchedKec.n,
        matchedDesa?.n || ""
      ),
    };
  }

  // Jika kecamatan tidak ditulis, cari kecocokan nama desa yang UNIK di seluruh Garut
  const desaHits: Array<{ kec: KecEntry; desa: DesaEntry }> = [];
  for (const kec of wilayah) {
    for (const desa of kec.d) {
      const desaNorm = normalizeExact(desa.n);
      if (
        desaNorm.length >= 4 &&
        (segments.some((seg) => seg === desaNorm) ||
          hasWordMatch(fullClean, desaNorm))
      ) {
        desaHits.push({ kec, desa });
      }
    }
  }

  if (desaHits.length === 1) {
    const { kec, desa } = desaHits[0];
    return {
      kecCode: kec.k,
      kecName: kec.n,
      desaCode: desa.k,
      desaName: desa.n,
      formattedDestination: formatGarutDestination(kec.n, desa.n),
    };
  }

  return null;
}

/**
 * GET /api/wilayah/garut
 * - ?match=<teks>: cocokkan teks bebas lokasi ke kode Kecamatan & Desa Garut
 * - Tanpa query: kembalikan daftar 42 Kecamatan (k, n)
 * - ?kdkec=010: kembalikan daftar Desa di Kecamatan tsb (k, n)
 * - ?kdkec=010&kddesa=006: kembalikan daftar SLS di Desa tsb (k, n)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
  const matchQuery = searchParams.get("match")?.trim() || "";
  if (matchQuery) {
    return NextResponse.json({
      match: matchGarutWilayahFromText(matchQuery),
    });
  }

  const kdkec = searchParams.get("kdkec")?.trim() || "";
  const kddesa = searchParams.get("kddesa")?.trim() || "";

  if (!kdkec) {
    return NextResponse.json({
      kecamatan: wilayah.map((kec) => ({ code: kec.k, name: kec.n })),
    });
  }

  const kec = wilayah.find((x) => x.k === kdkec);
  if (!kec) {
    return NextResponse.json({ desa: [], sls: [] });
  }

  if (!kddesa) {
    return NextResponse.json({
      desa: kec.d.map((d) => ({ code: d.k, name: d.n })),
    });
  }

  const desa = kec.d.find((x) => x.k === kddesa);
  if (!desa) {
    return NextResponse.json({ sls: [] });
  }

  return NextResponse.json({
    sls: desa.s.map(([code, name]) => ({ code, name })),
  });
}
