import { toTitleCase } from "@/lib/spkrt-form";
import {
  formatGarutDesaLabel,
  formatGarutDestination,
} from "@/lib/garut-kelurahan";

export type CustomFieldType =
  | "WILAYAH_GARUT"
  | "TEXT"
  | "TEXTAREA"
  | "RADIO"
  | "CHECKBOX"
  | "NUMBER";

export interface CustomFieldOption {
  value: string;
  label: string;
  hasReasonInput?: boolean;
}

export interface CustomFieldCondition {
  fieldKey: string;
  equalsValue: string;
}

export interface CustomFormField {
  id: string;
  key: string;
  label: string;
  type: CustomFieldType;
  required: boolean;
  placeholder?: string;
  options?: CustomFieldOption[];
  showIf?: CustomFieldCondition | null;
}

export interface CustomFormSchema {
  formTitle: string;
  destinationTemplate: string;
  perihalTemplate: string;
  narrativeTemplate: string;
  fields: CustomFormField[];
}

export interface WilayahGarutAnswer {
  kecCode: string;
  kecName: string;
  desaCode: string;
  desaName: string;
  slsCode: string;
  slsName: string;
}

export type CustomFormValues = Record<string, unknown>;

export function slugifyFieldKey(label: string, fallback = "field"): string {
  const cleaned = label
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 32);
  return cleaned || fallback;
}

export function createStarterCustomFormSchema(
  teamName: string
): CustomFormSchema {
  return {
    formTitle: `FORM PENGAWASAN LAPANGAN ${teamName.toUpperCase()}`,
    destinationTemplate: "{{tujuan_wilayah}}",
    perihalTemplate: `Melaksanakan Perjalanan Dinas Pengawasan Lapangan ${teamName}`,
    narrativeTemplate: [
      "- Mengunjungi petugas lapangan atas nama {{nama_petugas}} di {{alamat_wilayah}}.",
      "- Melakukan koordinasi lapangan dengan hasil: {{hasil_koordinasi}}.",
      "- Melakukan pengamatan pelaksanaan lapangan dengan hasil: {{hasil_pengamatan}}.",
      "- Memberikan catatan/kesimpulan pengawasan: {{kesimpulan}}.",
      "- Saran tindak lanjut untuk petugas: {{saran}}.",
    ].join("\n"),
    fields: [
      {
        id: "f_wilayah",
        key: "wilayah",
        label: "Wilayah Tugas (Kabupaten Garut)",
        type: "WILAYAH_GARUT",
        required: true,
      },
      {
        id: "f_petugas",
        key: "nama_petugas",
        label: "Nama Petugas Lapangan (PPL/PCL)",
        type: "TEXT",
        required: true,
        placeholder: "Masukkan nama petugas yang diawasi",
      },
      {
        id: "f_koordinasi",
        key: "hasil_koordinasi",
        label: "Hasil Koordinasi",
        type: "RADIO",
        required: true,
        options: [
          {
            value: "Berkoordinasi dengan baik dan lancar",
            label: "Berkoordinasi dengan baik dan lancar",
          },
          {
            value: "Berkoordinasi namun perlu pendampingan lanjutan",
            label: "Berkoordinasi namun perlu pendampingan lanjutan",
          },
          {
            value: "Tidak berhasil berkoordinasi",
            label: "Tidak berhasil berkoordinasi, karena...",
            hasReasonInput: true,
          },
        ],
      },
      {
        id: "f_pengamatan",
        key: "hasil_pengamatan",
        label: "Hasil Pengamatan Lapangan",
        type: "RADIO",
        required: false,
        options: [
          {
            value: "Sesuai dengan SOP dan pedoman kegiatan",
            label: "Sesuai dengan SOP dan pedoman kegiatan",
          },
          {
            value: "Sesuai SOP dengan beberapa catatan perbaikan",
            label: "Sesuai SOP dengan beberapa catatan perbaikan",
          },
          {
            value: "Perlu perbaikan mendasar",
            label: "Perlu perbaikan mendasar, karena...",
            hasReasonInput: true,
          },
        ],
        showIf: null,
      },
      {
        id: "f_kesimpulan",
        key: "kesimpulan",
        label: "Kesimpulan Hasil Pengawasan",
        type: "TEXTAREA",
        required: true,
        placeholder: "Ringkasan hasil kegiatan di lapangan",
      },
      {
        id: "f_saran",
        key: "saran",
        label: "Saran / Rekomendasi",
        type: "TEXTAREA",
        required: false,
        placeholder: "Isi saran jika ada (boleh dikosongkan)",
      },
    ],
  };
}

/**
 * Daftar chip variabel yang bisa diklik langsung oleh Admin saat menyusun Template Narasi LHP.
 */
export function getAvailableTemplateVariables(
  fields: CustomFormField[]
): Array<{ token: string; label: string; fieldKey: string }> {
  const vars: Array<{ token: string; label: string; fieldKey: string }> = [];
  for (const f of fields) {
    if (f.type === "WILAYAH_GARUT") {
      vars.push(
        { token: "tujuan_wilayah", label: "Tujuan (Desa/Kel, Kec)", fieldKey: f.key },
        { token: "desa_label", label: "Desa / Kelurahan (otomatis)", fieldKey: f.key },
        { token: "kecamatan", label: "Kecamatan", fieldKey: f.key },
        { token: "desa", label: "Nama Desa/Kelurahan", fieldKey: f.key },
        { token: "sls", label: "SLS/Sub-SLS", fieldKey: f.key },
        {
          token: "alamat_wilayah",
          label: "Alamat Wilayah Lengkap",
          fieldKey: f.key,
        }
      );
    } else {
      vars.push({ token: f.key, label: f.label, fieldKey: f.key });
    }
  }
  return vars;
}

export function isCustomFieldVisible(
  field: CustomFormField,
  values: CustomFormValues
): boolean {
  if (!field.showIf || !field.showIf.fieldKey) return true;
  const raw = values[field.showIf.fieldKey];
  if (typeof raw === "string") {
    return raw === field.showIf.equalsValue;
  }
  if (Array.isArray(raw)) {
    return raw.includes(field.showIf.equalsValue);
  }
  return false;
}

function getFieldTextValue(
  field: CustomFormField,
  values: CustomFormValues
): string {
  const raw = values[field.key];
  if (raw === undefined || raw === null) return "";

  if (field.type === "RADIO") {
    const str = String(raw).trim();
    if (!str) return "";
    const reason = String(values[`${field.key}__reason`] || "").trim();
    const chosen = field.options?.find((o) => o.value === str);
    if (chosen?.hasReasonInput && reason) {
      return `${str}, karena ${reason}`;
    }
    return str;
  }

  if (field.type === "CHECKBOX") {
    if (Array.isArray(raw)) {
      return raw
        .map((x) => String(x).trim())
        .filter(Boolean)
        .join(", ");
    }
    return String(raw).trim();
  }

  return String(raw).trim();
}

export function buildVariableMap(
  schema: CustomFormSchema,
  values: CustomFormValues
): {
  map: Record<string, string>;
  hiddenTokens: Set<string>;
} {
  const map: Record<string, string> = {};
  const hiddenTokens = new Set<string>();

  for (const f of schema.fields) {
    const visible = isCustomFieldVisible(f, values);
    if (f.type === "WILAYAH_GARUT") {
      const w = (values[f.key] || {}) as Partial<WilayahGarutAnswer>;
      const kec = w.kecName ? toTitleCase(w.kecName) : "";
      const desa = w.desaName ? toTitleCase(w.desaName) : "";
      const sls = w.slsName ? toTitleCase(w.slsName) : "";
      const desaLabel =
        w.desaName ? formatGarutDesaLabel(w.kecName || "", w.desaName) : "";
      const tujuanWilayah = formatGarutDestination(
        w.kecName || "",
        w.desaName || ""
      );
      const alamatWilayah = [
        desaLabel || (desa ? `Desa/Kel. ${desa}` : ""),
        sls,
        kec ? `Kec. ${kec}` : "",
      ]
        .filter(Boolean)
        .join(", ");

      if (!visible) {
        hiddenTokens.add("tujuan_wilayah");
        hiddenTokens.add("desa_label");
        hiddenTokens.add("kecamatan");
        hiddenTokens.add("desa");
        hiddenTokens.add("sls");
        hiddenTokens.add("alamat_wilayah");
      } else {
        map.tujuan_wilayah = tujuanWilayah;
        map.desa_label = desaLabel;
        map.kecamatan = kec;
        map.desa = desa;
        map.sls = sls;
        map.alamat_wilayah = alamatWilayah;
      }
    } else {
      if (!visible) {
        hiddenTokens.add(f.key);
      } else {
        map[f.key] = getFieldTextValue(f, values);
      }
    }
  }

  return { map, hiddenTokens };
}

/**
 * Merender template string dengan placeholder {{token}}:
 * - Jika sebuah baris merujuk variabel dari pertanyaan yang di-skip (hidden), baris tsb otomatis dilewati!
 * - Jika variabel opsional kosong di dalam sebuah baris yang hanya berisi label+variabel (atau kosong), teks tetap rapi tanpa spasi ganda.
 */
export function renderCustomTemplate(
  template: string,
  schema: CustomFormSchema,
  values: CustomFormValues,
  isSamplePreview = false
): string {
  const { map, hiddenTokens } = buildVariableMap(schema, values);

  const lines = template.split(/\r?\n/);
  const renderedLines: string[] = [];

  for (const line of lines) {
    const tokensInLine = Array.from(line.matchAll(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g)).map(
      (m) => m[1]
    );

    // Lewati seluruh baris jika ada variabel dari pertanyaan yang kena skip logic
    if (tokensInLine.some((t) => hiddenTokens.has(t))) {
      continue;
    }

    // Jika baris punya variabel dan SEMUA variabel opsional di baris tersebut kosong (dan bukan mode preview), lewati baris agar LHP tetap rapi
    if (
      !isSamplePreview &&
      tokensInLine.length > 0 &&
      tokensInLine.every((t) => {
        const val = map[t];
        const field = schema.fields.find(
          (f) =>
            f.key === t ||
            (f.type === "WILAYAH_GARUT" &&
              [
                "tujuan_wilayah",
                "desa_label",
                "kecamatan",
                "desa",
                "sls",
                "alamat_wilayah",
              ].includes(t))
        );
        return field && !field.required && (!val || val.trim() === "");
      })
    ) {
      continue;
    }

    const replaced = line
      .replace(/\{\{\s*([a-zA-Z0-9_]+)\s*\}\}/g, (_match, token: string) => {
        const val = map[token];
        if (val && val.trim() !== "") return val;
        if (isSamplePreview) return `[${token}]`;
        return "";
      })
      .replace(/\s{2,}/g, " ")
      .replace(/\s+([.,;:])/g, "$1")
      .trim();

    if (replaced) {
      renderedLines.push(replaced);
    }
  }

  return renderedLines.join("\n");
}

export function buildSampleValuesForPreview(
  schema: CustomFormSchema
): CustomFormValues {
  const sample: CustomFormValues = {};
  for (const f of schema.fields) {
    if (f.type === "WILAYAH_GARUT") {
      sample[f.key] = {
        kecCode: "170",
        kecName: "TAROGONG KIDUL",
        desaCode: "003",
        desaName: "SUKAGALIH",
        slsCode: "0001",
        slsName: "RT 001 RW 001",
      };
    } else if (f.type === "RADIO" && f.options && f.options.length > 0) {
      sample[f.key] = f.options[0].value;
    } else if (f.type === "CHECKBOX" && f.options && f.options.length > 0) {
      sample[f.key] = [f.options[0].value];
    } else if (f.type === "NUMBER") {
      sample[f.key] = "10";
    } else {
      sample[f.key] = `[Contoh ${f.label}]`;
    }
  }
  return sample;
}

/**
 * Format jawaban field menjadi teks rapi untuk tabel Form + LHP (DOCX & PDF)
 */
export function formatCustomFieldAnswer(
  field: CustomFormField,
  values: CustomFormValues
): string {
  if (!isCustomFieldVisible(field, values)) {
    return "(Dilewati sesuai kondisi jawaban)";
  }

  if (field.type === "WILAYAH_GARUT") {
    const w = (values[field.key] || {}) as Partial<WilayahGarutAnswer>;
    const parts = [
      w.kecName ? `Kec. (${w.kecCode || "---"}) ${w.kecName}` : "",
      w.desaName ? `Desa/Kel. (${w.desaCode || "---"}) ${w.desaName}` : "",
      w.slsName ? `SLS [${w.slsCode || "---"}] ${w.slsName}` : "",
    ].filter(Boolean);
    return parts.length > 0 ? parts.join(" | ") : "-";
  }

  const text = getFieldTextValue(field, values);
  return text || "-";
}
