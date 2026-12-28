import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";

interface DesaAcc {
  k: string;
  n: string;
  slsMap: Map<string, string>;
}

interface KecAcc {
  k: string;
  n: string;
  desaMap: Map<string, DesaAcc>;
}

function cellText(val: ExcelJS.CellValue): string {
  if (val === null || val === undefined) return "";
  if (typeof val === "object") {
    if ("text" in val && typeof val.text === "string") return val.text.trim();
    if ("richText" in val && Array.isArray(val.richText)) {
      return val.richText
        .map((r) => r.text || "")
        .join("")
        .trim();
    }
    if ("result" in val && val.result !== undefined && val.result !== null) {
      return String(val.result).trim();
    }
  }
  return String(val).trim();
}

function padCode(raw: string, width: number): string {
  const digits = raw.replace(/\s+/g, "");
  if (/^\d+$/.test(digits) && digits.length < width) {
    return digits.padStart(width, "0");
  }
  return digits;
}

async function main() {
  const inputPath =
    process.argv[2] || path.join(process.cwd(), "list_sls.xlsx");
  const outPath = path.join(process.cwd(), "src", "data", "garut-wilayah.json");

  if (!fs.existsSync(inputPath)) {
    throw new Error(`File tidak ditemukan: ${inputPath}`);
  }

  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(inputPath);

  // Pilih sheet pertama yang berisi data header kdkec/nmkec/kddesa/nmdesa/kdsls/nmsls
  let sheet = wb.worksheets[0];
  let headerRowIdx = 1;
  let colMap = {
    kdkec: 1,
    nmkec: 2,
    kddesa: 3,
    nmdesa: 4,
    kdsls: 5,
    nmsls: 6,
  };

  for (const ws of wb.worksheets) {
    if (ws.rowCount < 2) continue;
    const row1 = ws.getRow(1);
    const headers: Record<string, number> = {};
    row1.eachCell((cell, colNumber) => {
      const h = cellText(cell.value).toLowerCase().replace(/\s+/g, "");
      if (h) headers[h] = colNumber;
    });
    if (headers.kdkec && headers.nmkec && headers.kddesa && headers.nmdesa) {
      sheet = ws;
      headerRowIdx = 1;
      colMap = {
        kdkec: headers.kdkec,
        nmkec: headers.nmkec,
        kddesa: headers.kddesa,
        nmdesa: headers.nmdesa,
        kdsls: headers.kdsls || 5,
        nmsls: headers.nmsls || 6,
      };
      break;
    }
  }

  const kecMap = new Map<string, KecAcc>();
  let processedRows = 0;

  sheet.eachRow((row, rowNumber) => {
    if (rowNumber <= headerRowIdx) return;

    const kdkec = padCode(cellText(row.getCell(colMap.kdkec).value), 3);
    const nmkec = cellText(row.getCell(colMap.nmkec).value).toUpperCase();
    const kddesa = padCode(cellText(row.getCell(colMap.kddesa).value), 3);
    const nmdesa = cellText(row.getCell(colMap.nmdesa).value).toUpperCase();
    const kdsls = padCode(cellText(row.getCell(colMap.kdsls).value), 4);
    const nmsls = cellText(row.getCell(colMap.nmsls).value)
      .replace(/\s+/g, " ")
      .toUpperCase();

    if (!kdkec || !nmkec || !kddesa || !nmdesa) return;
    processedRows++;

    let kec = kecMap.get(kdkec);
    if (!kec) {
      kec = { k: kdkec, n: nmkec, desaMap: new Map() };
      kecMap.set(kdkec, kec);
    }

    let desa = kec.desaMap.get(kddesa);
    if (!desa) {
      desa = { k: kddesa, n: nmdesa, slsMap: new Map() };
      kec.desaMap.set(kddesa, desa);
    }

    if (kdsls) {
      const existingName = desa.slsMap.get(kdsls);
      if (!existingName || (nmsls && nmsls.length > existingName.length)) {
        desa.slsMap.set(kdsls, nmsls || `SLS ${kdsls}`);
      }
    }
  });

  const output = Array.from(kecMap.values())
    .sort((a, b) => a.k.localeCompare(b.k))
    .map((kec) => ({
      k: kec.k,
      n: kec.n,
      d: Array.from(kec.desaMap.values())
        .sort((a, b) => a.k.localeCompare(b.k))
        .map((desa) => ({
          k: desa.k,
          n: desa.n,
          s: Array.from(desa.slsMap.entries()).sort((a, b) =>
            a[0].localeCompare(b[0])
          ),
        })),
    }));

  const totalDesa = output.reduce((acc, k) => acc + k.d.length, 0);
  const totalSls = output.reduce(
    (acc, k) => acc + k.d.reduce((dAcc, d) => dAcc + d.s.length, 0),
    0
  );

  fs.writeFileSync(outPath, JSON.stringify(output), "utf8");

  console.log(
    `Sinkronisasi selesai (${sheet.name}): ${processedRows} baris -> ${output.length} Kecamatan, ${totalDesa} Desa/Kelurahan, ${totalSls} SLS ditulis ke ${outPath}`
  );
}

main().catch((err) => {
  console.error("Gagal sinkronisasi list_sls.xlsx:", err);
  process.exit(1);
});
