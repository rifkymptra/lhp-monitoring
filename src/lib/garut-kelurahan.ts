/**
 * Daftar resmi 21 Kelurahan di Kabupaten Garut (BPS Kabupaten Garut):
 * - Kec. Garut Kota (11)
 * - Kec. Tarogong Kidul (5)
 * - Kec. Karangpawitan (4)
 * - Kec. Tarogong Kaler (1)
 *
 * File ini sengaja terpisah dari garut-wilayah.json agar aman diimpor
 * oleh Client Component tanpa membebani ukuran bundle browser.
 */
export const GARUT_KELURAHAN_KEYS = new Set<string>([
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

function normalizeWilayahPart(input: string): string {
  return input
    .toLowerCase()
    .replace(
      /^(desa|kelurahan|kel\.?|kecamatan|kec\.?|kabupaten|kab\.?|kota)\s+/i,
      ""
    )
    .replace(/[.,()/-]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function titleCaseWilayah(input: string): string {
  return input
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => {
      if (w === "rt" || w === "rw" || w === "sls") return w.toUpperCase();
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

export function isGarutKelurahan(kecName: string, desaName: string): boolean {
  const kecKey = normalizeWilayahPart(kecName);
  const desaKey = normalizeWilayahPart(desaName);
  if (!kecKey || !desaKey) return false;
  return GARUT_KELURAHAN_KEYS.has(`${kecKey}|${desaKey}`);
}

/**
 * Mengembalikan "Kelurahan <Nama>" untuk 21 Kelurahan resmi Kabupaten Garut,
 * atau "Desa <Nama>" untuk wilayah lainnya.
 */
export function formatGarutDesaLabel(
  kecName: string,
  desaName: string
): string {
  const cleanDesa = normalizeWilayahPart(desaName);
  if (!cleanDesa) return "";
  const formattedName = titleCaseWilayah(cleanDesa);
  return isGarutKelurahan(kecName, cleanDesa)
    ? `Kelurahan ${formattedName}`
    : `Desa ${formattedName}`;
}

/**
 * Format tujuan standar BPS Garut:
 * - "Desa Cintakarya, Kecamatan Samarang"
 * - "Kelurahan Pataruman, Kecamatan Tarogong Kidul"
 * - Fallback bila desa belum dipilih: "Kecamatan Samarang"
 */
export function formatGarutDestination(
  kecName: string,
  desaName?: string
): string {
  const cleanKec = normalizeWilayahPart(kecName);
  if (!cleanKec) return "";
  const kecLabel = `Kecamatan ${titleCaseWilayah(cleanKec)}`;
  const desaLabel = desaName ? formatGarutDesaLabel(cleanKec, desaName) : "";
  return desaLabel ? `${desaLabel}, ${kecLabel}` : kecLabel;
}
