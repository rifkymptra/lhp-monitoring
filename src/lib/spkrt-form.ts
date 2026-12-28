import { formatGarutDestination } from "@/lib/garut-kelurahan";

export interface Spkrt2027FormData {
  provinsiCode: string;
  provinsiName: string;
  kabCode: string;
  kabName: string;
  kecCode: string;
  kecName: string;
  desaCode: string;
  desaName: string;
  slsCode: string;
  slsName: string;
  sampleCode: string;
  nurtUtama: string;
  nurtPengganti: string;
  respondenName: string;
  alamat: string;
  kodeGolongan: string;
  pplName: string;
  pplCode: string;
  pmlName: string;
  pmlCode: string;
  jenisPengawasan: 1 | 2 | 3 | 4 | null;
  koordinasi: 1 | 2 | 3 | null;
  koordinasiAlasan: string;
  kunjungan: 1 | 2 | 3 | null;
  kunjunganAlasan: string;
  pencacahan: 1 | 2 | 3 | 4 | null;
  rekomendasiPencacahan: string;
  pengisianDokumen: 1 | 2 | 3 | 4 | null;
  rekomendasiPengisian: string;
  kesimpulan: string;
  saran: string;
}

export const SPKRT_JENIS_PENGAWASAN = [
  {
    value: 1 as const,
    label: "Identifikasi dan/atau pemutakhiran daftar Rumah Tangga",
  },
  {
    value: 2 as const,
    label: "Pendataan Bulanan Kuesioner (VPKRT27-BL dan VPKRT27-BLp)",
  },
  {
    value: 3 as const,
    label: "Pendataan Kuesioner VPKRT27-HR dan VPKRT27-HRp",
  },
  {
    value: 4 as const,
    label: "Pendataan Kuesioner VPKRT27-S",
  },
];

export const SPKRT_KOORDINASI_OPTIONS = [
  {
    value: 1 as const,
    formLabel: "PPL berkoordinasi dan mampu menjelaskan maksud-tujuan",
    narrativeText: "berkoordinasi dan mampu menjelaskan maksud-tujuan",
  },
  {
    value: 2 as const,
    formLabel: "PPL berkoordinasi tetapi kurang mampu menjelaskan maksud-tujuan",
    narrativeText: "berkoordinasi tetapi kurang mampu menjelaskan maksud-tujuan",
  },
  {
    value: 3 as const,
    formLabel: "PPL tidak berkoordinasi, karena…",
    narrativeText: "tidak berkoordinasi",
  },
];

export const SPKRT_KUNJUNGAN_OPTIONS = [
  {
    value: 1 as const,
    formLabel: "Benar mengunjungi responden sebagai objek pengawasan",
    narrativeText: "benar mengunjungi responden sebagai objek pengawasan",
  },
  {
    value: 2 as const,
    formLabel: "Mengunjungi responden lain karena objek tidak bisa ditemui",
    narrativeText: "mengunjungi responden lain karena objek tidak bisa ditemui",
  },
  {
    value: 3 as const,
    formLabel: "Tidak berhasil melakukan kunjungan, karena…",
    narrativeText: "tidak berhasil melakukan kunjungan",
  },
];

export const SPKRT_PENGAMATAN_OPTIONS = [
  {
    value: 1 as const,
    label: "mampu melaksanakan dengan baik dan sesuai dengan SOP",
  },
  {
    value: 2 as const,
    label:
      "mampu melaksanakan sesuai SOP tetapi ada beberapa hal yang perlu perbaikan",
  },
  {
    value: 3 as const,
    label: "tidak mampu melaksanakan dengan baik dan tidak sesuai SOP",
  },
  {
    value: 4 as const,
    label: "Responden tidak merespon (non-respon)",
  },
];

export function createEmptySpkrtFormData(
  pmlName = "",
  pmlCode = ""
): Spkrt2027FormData {
  return {
    provinsiCode: "32",
    provinsiName: "JAWA BARAT",
    kabCode: "05",
    kabName: "GARUT",
    kecCode: "",
    kecName: "",
    desaCode: "",
    desaName: "",
    slsCode: "",
    slsName: "",
    sampleCode: "",
    nurtUtama: "",
    nurtPengganti: "",
    respondenName: "",
    alamat: "",
    kodeGolongan: "",
    pplName: "",
    pplCode: "",
    pmlName,
    pmlCode,
    jenisPengawasan: null,
    koordinasi: null,
    koordinasiAlasan: "",
    kunjungan: null,
    kunjunganAlasan: "",
    pencacahan: null,
    rekomendasiPencacahan: "",
    pengisianDokumen: null,
    rekomendasiPengisian: "",
    kesimpulan: "",
    saran: "",
  };
}

export function toTitleCase(input: string): string {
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

export function buildSpkrtDestination(data: Spkrt2027FormData): string {
  return formatGarutDestination(data.kecName, data.desaName);
}

export function buildSpkrtPerihal(data: Spkrt2027FormData): string {
  const chosen = SPKRT_JENIS_PENGAWASAN.find(
    (x) => x.value === data.jenisPengawasan
  );
  if (!chosen) {
    return "Pengawasan Lapangan Survei Pola Konsumsi Rumah Tangga (SPKRT) 2027";
  }
  return `Pengawasan Lapangan ${chosen.label} Survei Pola Konsumsi Rumah Tangga (SPKRT) 2027`;
}

export function getKoordinasiSummary(data: Spkrt2027FormData): string {
  const opt = SPKRT_KOORDINASI_OPTIONS.find((x) => x.value === data.koordinasi);
  if (!opt) return "...";
  if (opt.value === 3) {
    return data.koordinasiAlasan.trim()
      ? `${opt.narrativeText}, karena ${data.koordinasiAlasan.trim()}`
      : opt.narrativeText;
  }
  return opt.narrativeText;
}

export function getKunjunganSummary(data: Spkrt2027FormData): string {
  const opt = SPKRT_KUNJUNGAN_OPTIONS.find((x) => x.value === data.kunjungan);
  if (!opt) return "...";
  if (opt.value === 3) {
    return data.kunjunganAlasan.trim()
      ? `${opt.narrativeText}, karena ${data.kunjunganAlasan.trim()}`
      : opt.narrativeText;
  }
  return opt.narrativeText;
}

export function getPengamatanLabel(val: 1 | 2 | 3 | 4 | null): string {
  return (
    SPKRT_PENGAMATAN_OPTIONS.find((x) => x.value === val)?.label || "..."
  );
}

/**
 * Menghasilkan narasi LHP dengan poin strip ("-") otomatis dari isian Form Pengawasan SPKRT 2027.
 * - Nama KRT (responden) bersifat opsional; kalimat tetap mengalir natural jika kosong.
 * - Skip logic: Jika P.16 = 3 (Tidak berhasil melakukan kunjungan), poin P.17 & P.18 dilewati otomatis.
 */
export function buildSpkrtLhpNarrative(data: Spkrt2027FormData): string {
  const ppl = data.pplName.trim() || "[Nama PPL]";
  const alamat =
    data.alamat.trim() ||
    [
      data.desaName ? `Desa/Kel. ${toTitleCase(data.desaName)}` : "",
      data.slsName ? toTitleCase(data.slsName) : "",
    ]
      .filter(Boolean)
      .join(", ") ||
    "[Alamat Wilayah]";
  const responden = data.respondenName.trim();
  const hasilKoordinasi = getKoordinasiSummary(data);
  const hasilKunjungan = getKunjunganSummary(data);
  const visited = data.kunjungan === 1 || data.kunjungan === 2;

  const points: string[] = [
    `Mengunjungi petugas PPL SPKRT atas nama ${ppl}.`,
    `Bersama PCL berkoordinasi ke ${alamat}.`,
    `Menjelaskan maksud dan tujuan kegiatan pengamatan SPKRT di wilayah ${alamat} bersangkutan, PPL ${hasilKoordinasi}.`,
    responden
      ? `Dilanjutkan dengan mengunjungi rumah tangga sampel ${responden} yang tercatat sebagai sampel dan PPL ${hasilKunjungan}.`
      : `Dilanjutkan dengan mengunjungi rumah tangga sampel yang tercatat sebagai sampel dan PPL ${hasilKunjungan}.`,
  ];

  if (visited) {
    const hasilPencacahan = getPengamatanLabel(data.pencacahan);
    const pencacahanPrefix = data.pencacahan === 4 ? "" : "PPL ";
    const rekomPencacahan = data.rekomendasiPencacahan.trim();
    points.push(
      `Mengawasi kegiatan pencacahan, ${pencacahanPrefix}${hasilPencacahan}${
        rekomPencacahan
          ? ` dan merekomendasikan PPL ${rekomPencacahan}`
          : ""
      }.`
    );

    const hasilPengisian = getPengamatanLabel(data.pengisianDokumen);
    const pengisianPrefix = data.pengisianDokumen === 4 ? "" : "PPL ";
    const rekomPengisian = data.rekomendasiPengisian.trim();
    points.push(
      `Memeriksa hasil pengisian dokumen responden dan proses penyalinan dokumen oleh PPL, ${pengisianPrefix}${hasilPengisian}${
        rekomPengisian
          ? ` dan merekomendasikan PPL ${rekomPengisian}`
          : ""
      }.`
    );
  }

  const kesimpulan = data.kesimpulan.trim() || "[Kesimpulan]";
  const saran = data.saran.trim();
  points.push(
    `Kegiatan pengawasan selesai dengan kesimpulan ${kesimpulan}${
      saran ? `, kemudian memberikan saran rekomendasi kepada PPL ${saran}` : ""
    }.`
  );

  points.push(
    `Melampirkan laporan kegiatan pengawasan kepada PJK SPKRT 2027 sebagai objek penjaminan kualitas.`
  );

  return points.map((p) => `- ${p}`).join("\n");
}
