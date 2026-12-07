import { NextResponse } from "next/server";
import wilayahRaw from "@/data/garut-wilayah.json";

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

/**
 * GET /api/wilayah/garut
 * - Tanpa query: kembalikan daftar 42 Kecamatan (k, n)
 * - ?kdkec=010: kembalikan daftar Desa di Kecamatan tsb (k, n)
 * - ?kdkec=010&kddesa=006: kembalikan daftar SLS di Desa tsb (k, n)
 */
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url);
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
