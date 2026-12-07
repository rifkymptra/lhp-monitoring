import { db } from "@/db";
import { appSettings } from "@/db/schema";

export interface OfficeHeadSettings {
  headOfficeTitle: string;
  headOfficeName: string;
  headOfficeNip: string;
}

const DEFAULTS: OfficeHeadSettings = {
  headOfficeTitle: "Kepala BPS Kabupaten Garut",
  headOfficeName: "Sidik Edi Sutopo, S.Si., M.Stat.",
  headOfficeNip: "19770526 199912 1 001",
};

export async function getOfficeHeadSettings(): Promise<OfficeHeadSettings> {
  try {
    const rows = await db.select().from(appSettings);
    const map = new Map(rows.map((r) => [r.key, r.value]));
    return {
      headOfficeTitle:
        map.get("head_office_title") || DEFAULTS.headOfficeTitle,
      headOfficeName: map.get("head_office_name") || DEFAULTS.headOfficeName,
      headOfficeNip: map.get("head_office_nip") || DEFAULTS.headOfficeNip,
    };
  } catch {
    return DEFAULTS;
  }
}
