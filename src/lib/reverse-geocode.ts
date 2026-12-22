import garutWilayahRaw from "@/data/garut-wilayah.json";
import { isGpsAccurateForLabel } from "@/lib/photo-stamp";

interface GarutDesaEntry {
  k: string;
  n: string;
}

interface GarutKecEntry {
  k: string;
  n: string;
  d: GarutDesaEntry[];
}

/**
 * Daftar 21 Kelurahan resmi di Kabupaten Garut (BPS Kabupaten Garut):
 * - Kec. Garut Kota (11)
 * - Kec. Tarogong Kidul (5)
 * - Kec. Karangpawitan (4)
 * - Kec. Tarogong Kaler (1)
 */
const GARUT_KELURAHAN_KEYS = new Set<string>([
  "garut kota|margawati",
  "garut kota|sukanegla",
  "garut kota|cimuncang",
  "garut kota|kotawetan",
  "garut kota|kotakulon",
  "garut kota|muara sanding",
  "garut kota|paminggir",
  "garut kota|regol",
  "garut kota|ciwalen",
  "garut kota|pakuwon",
  "garut kota|sukamantri",
  "tarogong kidul|sukakarya",
  "tarogong kidul|sukagalih",
  "tarogong kidul|sukajaya",
  "tarogong kidul|jayawaras",
  "tarogong kidul|pataruman",
  "karangpawitan|karangmulya",
  "karangpawitan|lebakjaya",
  "karangpawitan|sucikaler",
  "karangpawitan|lengkongjaya",
  "tarogong kaler|pananjung",
]);

function normalizeAdminName(input: string): string {
  return input
    .toLowerCase()
    .replace(/^(desa|kelurahan|kel\.?|kecamatan|kec\.?|kabupaten|kab\.?|kota)\s+/i, "")
    .replace(/[.,()/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function compactKey(input: string): string {
  return normalizeAdminName(input).replace(/\s+/g, "");
}

function toTitleCase(input: string): string {
  return input
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(" ");
}

interface NormalizedKec {
  displayName: string;
  normName: string;
  desaByNorm: Map<string, string>;
  desaByCompact: Map<string, string>;
}

interface GarutLookupIndex {
  kecByNorm: Map<string, NormalizedKec>;
  kecByCompact: Map<string, NormalizedKec>;
  uniqueDesaByNorm: Map<string, { desaDisplay: string; kecDisplay: string; kecNorm: string }>;
}

let cachedIndex: GarutLookupIndex | null = null;

function getGarutLookupIndex(): GarutLookupIndex {
  if (cachedIndex) return cachedIndex;

  const kecByNorm = new Map<string, NormalizedKec>();
  const kecByCompact = new Map<string, NormalizedKec>();
  const desaCount = new Map<string, number>();
  const desaFirst = new Map<
    string,
    { desaDisplay: string; kecDisplay: string; kecNorm: string }
  >();

  for (const kec of garutWilayahRaw as GarutKecEntry[]) {
    const kecDisplay = toTitleCase(kec.n);
    const kecNorm = normalizeAdminName(kec.n);
    const desaByNorm = new Map<string, string>();
    const desaByCompact = new Map<string, string>();

    for (const desa of kec.d) {
      const desaDisplay = toTitleCase(desa.n);
      const desaNorm = normalizeAdminName(desa.n);
      desaByNorm.set(desaNorm, desaDisplay);
      desaByCompact.set(compactKey(desa.n), desaDisplay);

      desaCount.set(desaNorm, (desaCount.get(desaNorm) || 0) + 1);
      if (!desaFirst.has(desaNorm)) {
        desaFirst.set(desaNorm, { desaDisplay, kecDisplay, kecNorm });
      }
    }

    const record: NormalizedKec = {
      displayName: kecDisplay,
      normName: kecNorm,
      desaByNorm,
      desaByCompact,
    };
    kecByNorm.set(kecNorm, record);
    kecByCompact.set(compactKey(kec.n), record);
  }

  const uniqueDesaByNorm = new Map<
    string,
    { desaDisplay: string; kecDisplay: string; kecNorm: string }
  >();
  for (const [norm, count] of desaCount.entries()) {
    if (count === 1) {
      const entry = desaFirst.get(norm);
      if (entry) uniqueDesaByNorm.set(norm, entry);
    }
  }

  cachedIndex = { kecByNorm, kecByCompact, uniqueDesaByNorm };
  return cachedIndex;
}

function formatGarutPair(kecNorm: string, kecDisplay: string, desaDisplay: string): string {
  const desaNorm = normalizeAdminName(desaDisplay);
  const isKelurahan = GARUT_KELURAHAN_KEYS.has(`${kecNorm}|${desaNorm}`);
  const prefix = isKelurahan ? "Kelurahan" : "Desa";
  return `${prefix} ${desaDisplay}, Kecamatan ${kecDisplay}`;
}

interface NominatimAddress {
  village?: string;
  suburb?: string;
  hamlet?: string;
  neighbourhood?: string;
  quarter?: string;
  town?: string;
  municipality?: string;
  city_district?: string;
  county?: string;
  city?: string;
  state_district?: string;
  state?: string;
}

interface NominatimReverseResponse {
  display_name?: string;
  address?: NominatimAddress;
}

/**
 * Normalisasi respon Nominatim terhadap kamus resmi wilayah BPS Kabupaten Garut
 * (42 Kecamatan, 422 Desa/Kelurahan). Jika di luar Garut (misal dinas ke Bandung/Jakarta),
 * tetap menghasilkan label wilayah yang rapi.
 */
export function normalizeNominatimLocation(
  payload: NominatimReverseResponse
): string | null {
  const addr = payload.address || {};
  const displayTokens = (payload.display_name || "")
    .split(",")
    .map((t) => t.trim())
    .filter(Boolean);

  const addrTokens = [
    addr.village,
    addr.suburb,
    addr.quarter,
    addr.hamlet,
    addr.neighbourhood,
    addr.municipality,
    addr.city_district,
    addr.town,
    addr.county,
    addr.city,
    addr.state_district,
  ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);

  const allTokens = [...addrTokens, ...displayTokens];
  const index = getGarutLookupIndex();

  const mentionsGarut = allTokens.some((t) =>
    normalizeAdminName(t).includes("garut")
  );

  // 1. Cari Kecamatan Garut resmi (utamakan token yang berawalan "Kecamatan" atau cocok langsung)
  let matchedKec: NormalizedKec | null = null;
  const prioritizedKecTokens = [
    addr.municipality,
    addr.city_district,
    addr.suburb,
    addr.town,
    addr.county,
    ...displayTokens,
  ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);

  for (const raw of prioritizedKecTokens) {
    // Hindari tertukar antara "Kabupaten Garut" vs Kecamatan "Garut Kota"
    const lower = raw.toLowerCase().trim();
    if (lower === "garut" || lower === "kabupaten garut") continue;

    const norm = normalizeAdminName(raw);
    const comp = compactKey(raw);
    const hit = index.kecByNorm.get(norm) || index.kecByCompact.get(comp);
    if (hit) {
      matchedKec = hit;
      break;
    }
  }

  // 2. Jika Kecamatan Garut ketemu, cocokkan Desa/Kelurahan resmi di dalamnya
  if (matchedKec) {
    const villageTokens = [
      addr.village,
      addr.suburb,
      addr.quarter,
      addr.hamlet,
      addr.neighbourhood,
      addr.town,
      ...displayTokens,
    ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);

    for (const raw of villageTokens) {
      const norm = normalizeAdminName(raw);
      const comp = compactKey(raw);
      if (norm === matchedKec.normName) {
        // Boleh cocok jika nama desa memang sama dengan nama kecamatan (misal Desa Cisewu di Kec. Cisewu),
        // tapi hanya jika raw memang berasal dari field village/suburb atau tidak diawali "kecamatan"
        if (/^kecamatan\b|^kec\.?\b/i.test(raw.trim())) continue;
      }
      const desaHit =
        matchedKec.desaByNorm.get(norm) || matchedKec.desaByCompact.get(comp);
      if (desaHit) {
        return formatGarutPair(matchedKec.normName, matchedKec.displayName, desaHit);
      }
    }

    // Kecamatan ketemu, tapi desa di OSM tidak masuk daftar — pakai nama village mentah jika ada
    const rawVillage = addr.village || addr.suburb || addr.hamlet;
    if (rawVillage) {
      const vNorm = normalizeAdminName(rawVillage);
      if (vNorm && vNorm !== matchedKec.normName && vNorm !== "garut") {
        const isKel = /^kel(urahan)?\.?\s/i.test(rawVillage.trim());
        return `${isKel ? "Kelurahan" : "Desa"} ${toTitleCase(vNorm)}, Kecamatan ${matchedKec.displayName}`;
      }
    }
    return `Kecamatan ${matchedKec.displayName}, Kabupaten Garut`;
  }

  // 3. Jika Kecamatan tidak disebut di OSM tapi berada di area Garut, cocokkan Desa unik Garut
  if (mentionsGarut) {
    const villageTokens = [
      addr.village,
      addr.suburb,
      addr.quarter,
      addr.hamlet,
      ...displayTokens,
    ].filter((x): x is string => typeof x === "string" && x.trim().length > 0);

    for (const raw of villageTokens) {
      const norm = normalizeAdminName(raw);
      const uniqueHit = index.uniqueDesaByNorm.get(norm);
      if (uniqueHit) {
        return formatGarutPair(
          uniqueHit.kecNorm,
          uniqueHit.kecDisplay,
          uniqueHit.desaDisplay
        );
      }
    }
  }

  // 4. Fallback luar Kabupaten Garut (misal perjalanan dinas ke Bandung / Jakarta)
  const rawDesa = addr.village || addr.suburb || addr.quarter || addr.hamlet || "";
  const rawKec = addr.municipality || addr.city_district || addr.town || "";
  const rawKabKota = addr.city || addr.county || "";

  const cleanDesa = normalizeAdminName(rawDesa);
  const cleanKec = normalizeAdminName(rawKec);

  if (cleanDesa && cleanKec && cleanDesa !== cleanKec) {
    const isKel = /^kel(urahan)?\.?\s/i.test(rawDesa.trim()) || Boolean(addr.city);
    return `${isKel ? "Kelurahan" : "Desa"} ${toTitleCase(cleanDesa)}, Kecamatan ${toTitleCase(cleanKec)}`;
  }
  if (cleanDesa && rawKabKota) {
    const isKel = /^kel(urahan)?\.?\s/i.test(rawDesa.trim()) || Boolean(addr.city);
    return `${isKel ? "Kelurahan" : "Desa"} ${toTitleCase(cleanDesa)}, ${toTitleCase(rawKabKota)}`;
  }
  if (cleanKec && rawKabKota) {
    return `Kecamatan ${toTitleCase(cleanKec)}, ${toTitleCase(rawKabKota)}`;
  }
  if (rawKabKota) {
    return toTitleCase(rawKabKota);
  }
  return null;
}

// Cache ringan berbasis grid ~110m (3 angka di belakang koma) agar jepretan berdekatan 0ms
const MAX_CACHE_SIZE = 1000;
const geocodeCache = new Map<string, string | null>();

function cacheKeyFor(lat: number, lng: number): string {
  return `${lat.toFixed(3)},${lng.toFixed(3)}`;
}

function setCache(key: string, value: string | null) {
  if (geocodeCache.size >= MAX_CACHE_SIZE) {
    const oldestKey = geocodeCache.keys().next().value;
    if (oldestKey !== undefined) {
      geocodeCache.delete(oldestKey);
    }
  }
  geocodeCache.set(key, value);
}

/**
 * Melakukan reverse geocoding 1x saat foto diunggah dengan:
 * - Guard akurasi GPS (> 500m -> return null, tidak mencetak desa yang berisiko salah)
 * - Cache memori grid ~110m (0 ms untuk foto di titik yang sama)
 * - Timeout ketat 3,5 detik (tidak pernah membuat upload macet/gagal)
 */
export async function resolvePhotoLocationLabel(
  latitude: number | null | undefined,
  longitude: number | null | undefined,
  accuracyMeters?: number | null
): Promise<string | null> {
  if (
    typeof latitude !== "number" ||
    typeof longitude !== "number" ||
    Number.isNaN(latitude) ||
    Number.isNaN(longitude) ||
    !Number.isFinite(latitude) ||
    !Number.isFinite(longitude)
  ) {
    return null;
  }

  if (Math.abs(latitude) < 0.0001 && Math.abs(longitude) < 0.0001) {
    return null;
  }

  if (!isGpsAccurateForLabel(accuracyMeters)) {
    return null;
  }

  const key = cacheKeyFor(latitude, longitude);
  if (geocodeCache.has(key)) {
    return geocodeCache.get(key) ?? null;
  }

  try {
    const url = new URL("https://nominatim.openstreetmap.org/reverse");
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("lat", String(latitude));
    url.searchParams.set("lon", String(longitude));
    url.searchParams.set("zoom", "16");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("accept-language", "id");

    const res = await fetch(url.toString(), {
      headers: {
        "User-Agent": "SIPANDU-BPS-Garut/1.0 (https://lhp-bpsgarut.vercel.app)",
        Accept: "application/json",
      },
      signal: AbortSignal.timeout(3500),
      cache: "no-store",
    });

    if (!res.ok) {
      return null;
    }

    const data = (await res.json()) as NominatimReverseResponse;
    const label = normalizeNominatimLocation(data);
    setCache(key, label);
    return label;
  } catch {
    // Jika timeout atau jaringan sedang lambat, jangan gagalkan upload foto
    return null;
  }
}
