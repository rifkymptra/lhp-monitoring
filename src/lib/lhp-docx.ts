import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  PageBreak,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { fetchImageForDocument, fitDimensions, type FetchedImage } from "@/lib/image-fetch";
import { formatPhotoStamp } from "@/lib/photo-stamp";
import { formatIndonesianDate } from "@/lib/utils";
import {
  SPKRT_JENIS_PENGAWASAN,
  SPKRT_KOORDINASI_OPTIONS,
  SPKRT_KUNJUNGAN_OPTIONS,
  SPKRT_PENGAMATAN_OPTIONS,
  type Spkrt2027FormData,
} from "@/lib/spkrt-form";
import {
  formatCustomFieldAnswer,
  type CustomFormSchema,
  type CustomFormValues,
} from "@/lib/custom-form";
import type { OfficeHeadSettings } from "@/lib/settings";

export interface LhpDocumentData {
  id: string;
  destination: string;
  taskDate: string;
  perihal: string;
  reportContent: string;
  userName: string;
  userNip?: string | null;
  teamName: string;
  teamFormType?: string;
  teamFormSchema?: CustomFormSchema | null;
  formData?: Spkrt2027FormData | CustomFormValues | null;
  officeHead?: OfficeHeadSettings;
  mode?: "lhp" | "full";
  signatureUrl?: string | null;
  photos: Array<{
    imageUrl: string;
    caption?: string | null;
    locationLabel?: string | null;
    capturedAt?: Date | string | null;
  }>;
}

const THIN_BORDER = {
  style: BorderStyle.SINGLE,
  size: 4,
  color: "000000",
};

const NO_BORDER = {
  style: BorderStyle.NONE,
  size: 0,
  color: "FFFFFF",
};

const ALL_THIN = {
  top: THIN_BORDER,
  bottom: THIN_BORDER,
  left: THIN_BORDER,
  right: THIN_BORDER,
};

const ALL_NONE = {
  top: NO_BORDER,
  bottom: NO_BORDER,
  left: NO_BORDER,
  right: NO_BORDER,
};

function tRun(text: string, opts?: { bold?: boolean; size?: number; italics?: boolean; color?: string }) {
  return new TextRun({
    text,
    font: "Times New Roman",
    bold: opts?.bold ?? false,
    italics: opts?.italics ?? false,
    size: opts?.size ?? 22,
    color: opts?.color,
  });
}

type LoadedDocxPhoto = FetchedImage & {
  caption?: string | null;
  stamp?: string | null;
};

function buildPhotoElements(
  loadedPhotos: LoadedDocxPhoto[],
  singleMaxW = 420,
  singleMaxH = 235
): (Paragraph | Table)[] {
  const photoChildren: (Paragraph | Table)[] = [];
  if (loadedPhotos.length === 1) {
    const p = loadedPhotos[0];
    const dims = fitDimensions(p.width, p.height, singleMaxW, singleMaxH);
    photoChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 80, after: 40 },
        children: [
          new ImageRun({
            data: p.buffer,
            type: p.type,
            transformation: { width: dims.width, height: dims.height },
          }),
        ],
      })
    );
    if (p.stamp) {
      photoChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: p.caption ? 30 : 70 },
          children: [tRun(p.stamp, { size: 17, color: "1F2937" })],
        })
      );
    }
    if (p.caption) {
      photoChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 70 },
          children: [tRun(p.caption, { size: 17, italics: true, color: "444444" })],
        })
      );
    }
  } else if (loadedPhotos.length > 1) {
    const photoRows: TableRow[] = [];
    for (let i = 0; i < loadedPhotos.length; i += 2) {
      const left = loadedPhotos[i];
      const right = loadedPhotos[i + 1];

      const makePhotoCell = (item: LoadedDocxPhoto | undefined) => {
        if (!item) {
          return new TableCell({
            width: { size: 4600, type: WidthType.DXA },
            borders: ALL_NONE,
            children: [new Paragraph({})],
          });
        }
        const dims = fitDimensions(item.width, item.height, 235, 162);
        const cellChildren: Paragraph[] = [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 50, after: 35 },
            children: [
              new ImageRun({
                data: item.buffer,
                type: item.type,
                transformation: { width: dims.width, height: dims.height },
              }),
            ],
          }),
        ];
        if (item.stamp) {
          cellChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: item.caption ? 20 : 40 },
              children: [tRun(item.stamp, { size: 16, color: "1F2937" })],
            })
          );
        }
        if (item.caption) {
          cellChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 40 },
              children: [tRun(item.caption, { size: 16, italics: true, color: "444444" })],
            })
          );
        }
        return new TableCell({
          width: { size: 4600, type: WidthType.DXA },
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_NONE,
          children: cellChildren,
        });
      };

      photoRows.push(
        new TableRow({
          children: [makePhotoCell(left), makePhotoCell(right)],
        })
      );
    }

    photoChildren.push(
      new Table({
        width: { size: 9200, type: WidthType.DXA },
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        rows: photoRows,
      })
    );
  } else {
    photoChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 300, after: 300 },
        children: [
          tRun("(Belum ada foto dokumentasi)", {
            size: 20,
            color: "888888",
            italics: true,
          }),
        ],
      })
    );
  }
  return photoChildren;
}

async function buildSpkrtFormPages(
  data: LhpDocumentData,
  form: Spkrt2027FormData,
  formattedDate: string,
  signatureImg: FetchedImage | null,
  loadedPhotos: LoadedDocxPhoto[]
): Promise<(Paragraph | Table)[]> {
  const [bpsLogo, spkrtLogo] = await Promise.all([
    fetchImageForDocument("/assets/spkrt/image1.jpeg"),
    fetchImageForDocument("/assets/spkrt/image2.png"),
  ]);

  const head = data.officeHead || {
    headOfficeTitle: "Kepala BPS Kabupaten Garut",
    headOfficeName: "Sidik Edi Sutopo, S.Si., M.Stat.",
    headOfficeNip: "19770526 199912 1 001",
  };

  const cellPad = { top: 65, bottom: 65, left: 100, right: 100 };

  const headerTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [6940, 3000],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 6940, type: WidthType.DXA },
            borders: ALL_NONE,
            verticalAlign: VerticalAlign.CENTER,
            children: [
              ...(bpsLogo
                ? [
                    new Paragraph({
                      spacing: { after: 40 },
                      children: [
                        new ImageRun({
                          data: bpsLogo.buffer,
                          type: bpsLogo.type,
                          transformation: fitDimensions(
                            bpsLogo.width,
                            bpsLogo.height,
                            235,
                            52
                          ),
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                children: [
                  tRun("KABUPATEN GARUT", { bold: true, size: 22, color: "0F4C81" }),
                ],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3000, type: WidthType.DXA },
            borders: ALL_NONE,
            verticalAlign: VerticalAlign.CENTER,
            children: spkrtLogo
              ? [
                  new Paragraph({
                    alignment: AlignmentType.RIGHT,
                    children: [
                      new ImageRun({
                        data: spkrtLogo.buffer,
                        type: spkrtLogo.type,
                        transformation: fitDimensions(
                          spkrtLogo.width,
                          spkrtLogo.height,
                          86,
                          86
                        ),
                      }),
                    ],
                  }),
                ]
              : [new Paragraph({})],
          }),
        ],
      }),
    ],
  });

  const makeRow = (
    no: string,
    label: string,
    valueParagraphs: (Paragraph | Table)[]
  ) =>
    new TableRow({
      children: [
        new TableCell({
          width: { size: 600, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [tRun(no, { bold: true, size: 20 })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 3140, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: [new Paragraph({ children: [tRun(label, { size: 20 })] })],
        }),
        new TableCell({
          width: { size: 6200, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: valueParagraphs,
        }),
      ],
    });

  const choiceList = (
    items: Array<{ value: number; text: string }>,
    selected: number | null,
    extraNote?: string
  ): Paragraph[] =>
    items.map((item) => {
      const isSelected = selected === item.value;
      const suffix =
        isSelected && extraNote ? ` (${extraNote})` : "";
      return new Paragraph({
        spacing: { after: 35 },
        children: [
          tRun(`${isSelected ? "[v]" : "[ ]"} ${item.value}. ${item.text}${suffix}`, {
            bold: isSelected,
            size: 19,
          }),
        ],
      });
    });

  const visited = form.kunjungan === 1 || form.kunjungan === 2;

  const formTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [600, 3140, 6200],
    rows: [
      makeRow("1", "Provinsi", [
        new Paragraph({
          children: [tRun(`(${form.provinsiCode || "32"}) ${form.provinsiName || "JAWA BARAT"}`, { size: 20 })],
        }),
      ]),
      makeRow("2", "Kabupaten/Kota*)", [
        new Paragraph({
          children: [tRun(`(${form.kabCode || "05"}) ${form.kabName || "GARUT"}`, { size: 20 })],
        }),
      ]),
      makeRow("3", "Kecamatan", [
        new Paragraph({
          children: [
            tRun(
              form.kecName
                ? `(${form.kecCode || "---"}) ${form.kecName}`
                : "-",
              { size: 20 }
            ),
          ],
        }),
      ]),
      makeRow("4", "Desa/Kelurahan*)", [
        new Paragraph({
          children: [
            tRun(
              form.desaName
                ? `(${form.desaCode || "---"}) ${form.desaName}`
                : "-",
              { size: 20 }
            ),
          ],
        }),
      ]),
      makeRow("5", "Nama dan Kode SLS/Sub-SLS/Non-SLS", [
        new Paragraph({
          children: [
            tRun(
              [form.slsCode ? `[${form.slsCode}]` : "", form.slsName]
                .filter(Boolean)
                .join(" ") || "-",
              { size: 20 }
            ),
          ],
        }),
      ]),
      makeRow("6", "Nomor Kode Sampel", [
        new Paragraph({
          children: [tRun(form.sampleCode || "-", { size: 20 })],
        }),
      ]),
      makeRow("7", "Nomor Urut Rumah Tangga Hasil Pemutakhiran", [
        new Paragraph({
          spacing: { after: 30 },
          children: [tRun(`a. Utama : ${form.nurtUtama || "-"}`, { size: 20 })],
        }),
        new Paragraph({
          children: [tRun(`b. Pengganti : ${form.nurtPengganti || "-"}`, { size: 20 })],
        }),
      ]),
      makeRow("8", "Nama Kepala Rumah Tangga", [
        new Paragraph({
          children: [tRun(form.respondenName || "-", { size: 20 })],
        }),
      ]),
      makeRow("9", "Alamat", [
        new Paragraph({
          children: [tRun(form.alamat || "-", { size: 20 })],
        }),
      ]),
      makeRow("10", "Kode Golongan", [
        new Paragraph({
          children: [tRun(form.kodeGolongan || "-", { size: 20 })],
        }),
      ]),
      makeRow("11", "Nama Pencacah (PPL)", [
        new Paragraph({
          children: [tRun(form.pplName || "-", { size: 20 })],
        }),
      ]),
      makeRow("12", "Nama Pengawas (PML)", [
        new Paragraph({
          children: [tRun(form.pmlName || data.userName, { size: 20 })],
        }),
      ]),
      makeRow("13", "Tanggal Pengawasan", [
        new Paragraph({
          children: [tRun(formattedDate, { size: 20 })],
        }),
      ]),
      makeRow(
        "14",
        "Jenis Pengawasan",
        choiceList(
          SPKRT_JENIS_PENGAWASAN.map((x) => ({ value: x.value, text: x.label })),
          form.jenisPengawasan
        )
      ),
      makeRow(
        "15",
        "Koordinasi",
        choiceList(
          SPKRT_KOORDINASI_OPTIONS.map((x) => ({
            value: x.value,
            text: x.formLabel,
          })),
          form.koordinasi,
          form.koordinasi === 3 ? form.koordinasiAlasan : undefined
        )
      ),
      makeRow(
        "16",
        "Kunjungan",
        choiceList(
          SPKRT_KUNJUNGAN_OPTIONS.map((x) => ({
            value: x.value,
            text: x.formLabel,
          })),
          form.kunjungan,
          form.kunjungan === 3 ? form.kunjunganAlasan : undefined
        )
      ),
      makeRow(
        "17",
        "(Jika P.16 = 1 atau 2) Pengamatan Pencacahan & Rekomendasi",
        visited
          ? [
              ...choiceList(
                SPKRT_PENGAMATAN_OPTIONS.map((x) => ({
                  value: x.value,
                  text: x.label,
                })),
                form.pencacahan
              ),
              new Paragraph({
                spacing: { before: 60 },
                children: [
                  tRun("Rekomendasi: ", { bold: true, size: 19 }),
                  tRun(form.rekomendasiPencacahan || "-", { size: 19 }),
                ],
              }),
            ]
          : [
              new Paragraph({
                children: [
                  tRun("(Dilewati karena P.16 = 3 — Tidak berhasil kunjungan)", {
                    italics: true,
                    size: 19,
                    color: "666666",
                  }),
                ],
              }),
            ]
      ),
      makeRow(
        "18",
        "Pengamatan Pengisian Dokumen & Rekomendasi",
        visited
          ? [
              ...choiceList(
                SPKRT_PENGAMATAN_OPTIONS.map((x) => ({
                  value: x.value,
                  text: x.label,
                })),
                form.pengisianDokumen
              ),
              new Paragraph({
                spacing: { before: 60 },
                children: [
                  tRun("Rekomendasi: ", { bold: true, size: 19 }),
                  tRun(form.rekomendasiPengisian || "-", { size: 19 }),
                ],
              }),
            ]
          : [
              new Paragraph({
                children: [
                  tRun("(Dilewati karena P.16 = 3 — Tidak berhasil kunjungan)", {
                    italics: true,
                    size: 19,
                    color: "666666",
                  }),
                ],
              }),
            ]
      ),
      makeRow("19", "Kesimpulan Hasil Pengawasan", [
        new Paragraph({
          children: [tRun(form.kesimpulan || "-", { size: 20 })],
        }),
      ]),
      makeRow("20", "Saran Hasil Pengawasan", [
        new Paragraph({
          children: [tRun(form.saran || "-", { size: 20 })],
        }),
      ]),
      makeRow(
        "21",
        "Dokumentasi Pengawasan",
        buildPhotoElements(loadedPhotos, 340, 200)
      ),
    ],
  });

  const signTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [4970, 4970],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 4970, type: WidthType.DXA },
            borders: ALL_NONE,
            margins: { top: 200, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun("Mengetahui,", { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 760 },
                children: [tRun(head.headOfficeTitle, { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(head.headOfficeName, { bold: true, size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(`NIP. ${head.headOfficeNip}`, { size: 20 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 4970, type: WidthType.DXA },
            borders: ALL_NONE,
            margins: { top: 200, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(`Garut, ${formattedDate}`, { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: signatureImg ? 80 : 760 },
                children: [tRun("Pengawas,", { size: 21 })],
              }),
              ...(signatureImg
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 80 },
                      children: [
                        new ImageRun({
                          data: signatureImg.buffer,
                          type: signatureImg.type,
                          transformation: fitDimensions(
                            signatureImg.width,
                            signatureImg.height,
                            135,
                            65
                          ),
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  tRun(form.pmlName || data.userName, { bold: true, size: 21 }),
                ],
              }),
              ...(form.pmlCode || data.userNip
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [
                        tRun(`NIP. ${form.pmlCode || data.userNip}`, {
                          size: 20,
                        }),
                      ],
                    }),
                  ]
                : []),
            ],
          }),
        ],
      }),
    ],
  });

  return [
    headerTable,
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { before: 140, after: 180 },
      children: [
        tRun(
          "FORM PENGAWASAN LAPANGAN SURVEI POLA KONSUMSI RUMAH TANGGA (SPKRT) 2027",
          { bold: true, size: 22 }
        ),
      ],
    }),
    formTable,
    signTable,
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

async function buildCustomBuilderFormPages(
  data: LhpDocumentData,
  schema: CustomFormSchema,
  values: CustomFormValues,
  formattedDate: string,
  signatureImg: FetchedImage | null,
  loadedPhotos: LoadedDocxPhoto[]
): Promise<(Paragraph | Table)[]> {
  const bpsLogo = await fetchImageForDocument("/assets/spkrt/image1.jpeg");
  const head = data.officeHead || {
    headOfficeTitle: "Kepala BPS Kabupaten Garut",
    headOfficeName: "Sidik Edi Sutopo, S.Si., M.Stat.",
    headOfficeNip: "19770526 199912 1 001",
  };
  const cellPad = { top: 70, bottom: 70, left: 100, right: 100 };

  const makeRow = (no: string, label: string, answer: (Paragraph | Table)[]) =>
    new TableRow({
      children: [
        new TableCell({
          width: { size: 600, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: [
            new Paragraph({
              alignment: AlignmentType.CENTER,
              children: [tRun(no, { bold: true, size: 20 })],
            }),
          ],
        }),
        new TableCell({
          width: { size: 3340, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: [new Paragraph({ children: [tRun(label, { size: 20 })] })],
        }),
        new TableCell({
          width: { size: 6000, type: WidthType.DXA },
          margins: cellPad,
          verticalAlign: VerticalAlign.TOP,
          borders: ALL_THIN,
          children: answer,
        }),
      ],
    });

  const rows: TableRow[] = [
    makeRow("A", "Nama Petugas / Pengawas", [
      new Paragraph({ children: [tRun(data.userName, { size: 20 })] }),
    ]),
    makeRow("B", "Tanggal Pelaksanaan", [
      new Paragraph({ children: [tRun(formattedDate, { size: 20 })] }),
    ]),
    ...schema.fields.map((field, idx) =>
      makeRow(String(idx + 1), field.label, [
        new Paragraph({
          children: [
            tRun(formatCustomFieldAnswer(field, values), { size: 20 }),
          ],
        }),
      ])
    ),
    makeRow(
      String(schema.fields.length + 1),
      "Dokumentasi Kegiatan",
      buildPhotoElements(loadedPhotos, 340, 200)
    ),
  ];

  const formTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [600, 3340, 6000],
    rows,
  });

  const signTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [4970, 4970],
    rows: [
      new TableRow({
        children: [
          new TableCell({
            width: { size: 4970, type: WidthType.DXA },
            borders: ALL_NONE,
            margins: { top: 200, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun("Mengetahui,", { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: 720 },
                children: [tRun(head.headOfficeTitle, { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(head.headOfficeName, { bold: true, size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(`NIP. ${head.headOfficeNip}`, { size: 20 })],
              }),
            ],
          }),
          new TableCell({
            width: { size: 4970, type: WidthType.DXA },
            borders: ALL_NONE,
            margins: { top: 200, bottom: 80, left: 100, right: 100 },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(`Garut, ${formattedDate}`, { size: 21 })],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                spacing: { after: signatureImg ? 80 : 720 },
                children: [tRun("Petugas / Pengawas,", { size: 21 })],
              }),
              ...(signatureImg
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      spacing: { after: 80 },
                      children: [
                        new ImageRun({
                          data: signatureImg.buffer,
                          type: signatureImg.type,
                          transformation: fitDimensions(
                            signatureImg.width,
                            signatureImg.height,
                            135,
                            65
                          ),
                        }),
                      ],
                    }),
                  ]
                : []),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [tRun(data.userName, { bold: true, size: 21 })],
              }),
              ...(data.userNip
                ? [
                    new Paragraph({
                      alignment: AlignmentType.CENTER,
                      children: [tRun(`NIP. ${data.userNip}`, { size: 20 })],
                    }),
                  ]
                : []),
            ],
          }),
        ],
      }),
    ],
  });

  return [
    ...(bpsLogo
      ? [
          new Paragraph({
            spacing: { after: 40 },
            children: [
              new ImageRun({
                data: bpsLogo.buffer,
                type: bpsLogo.type,
                transformation: fitDimensions(bpsLogo.width, bpsLogo.height, 220, 48),
              }),
            ],
          }),
        ]
      : []),
    new Paragraph({
      spacing: { after: 120 },
      children: [tRun("KABUPATEN GARUT", { bold: true, size: 21, color: "0F4C81" })],
    }),
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 180 },
      children: [
        tRun(schema.formTitle || `FORM KEGIATAN ${data.teamName.toUpperCase()}`, {
          bold: true,
          size: 22,
        }),
      ],
    }),
    formTable,
    signTable,
    new Paragraph({ children: [new PageBreak()] }),
  ];
}

type ImageCache = Map<string, Promise<FetchedImage | null>>;

function fetchCachedImage(
  url: string,
  cache?: ImageCache
): Promise<FetchedImage | null> {
  if (!cache) return fetchImageForDocument(url);
  let pending = cache.get(url);
  if (!pending) {
    pending = fetchImageForDocument(url);
    cache.set(url, pending);
  }
  return pending;
}

const A4_SECTION_PROPS = {
  page: {
    size: {
      width: 11907,
      height: 16840,
    },
    margin: {
      top: 1021,
      right: 1021,
      bottom: 720,
      left: 1021,
    },
  },
};

async function buildSingleLhpDocxElements(
  data: LhpDocumentData,
  imageCache?: ImageCache
) {
  const formattedDate = formatIndonesianDate(data.taskDate);
  const signatureImg = data.signatureUrl
    ? await fetchCachedImage(data.signatureUrl, imageCache)
    : null;

  const loadedPhotos: LoadedDocxPhoto[] = (
    await Promise.all(
      data.photos.map(async (p) => {
        const fetched = await fetchCachedImage(p.imageUrl, imageCache);
        return fetched
          ? {
              ...fetched,
              caption: p.caption,
              stamp: formatPhotoStamp(p.locationLabel, p.capturedAt),
            }
          : null;
      })
    )
  ).filter((p): p is NonNullable<typeof p> => p !== null);

  // Build paragraphs for Laporan Kegiatan
  const rawParagraphs = data.reportContent
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean);

  const reportParagraphs =
    rawParagraphs.length > 0
      ? rawParagraphs.map(
          (text) =>
            new Paragraph({
              alignment: AlignmentType.JUSTIFIED,
              spacing: { after: 120, line: 276 },
              children: [
                new TextRun({
                  text,
                  font: "Times New Roman",
                  size: 24, // 12pt
                }),
              ],
            })
        )
      : [
          new Paragraph({
            spacing: { after: 120 },
            children: [
              new TextRun({
                text: "-",
                font: "Times New Roman",
                size: 24,
              }),
            ],
          }),
        ];

  const photoChildren = buildPhotoElements(loadedPhotos, 420, 245);

  // Signature cell content
  const signatureCellChildren: Paragraph[] = signatureImg
    ? [
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { before: 40, after: 40 },
          children: [
            new ImageRun({
              data: signatureImg.buffer,
              type: signatureImg.type,
              transformation: fitDimensions(
                signatureImg.width,
                signatureImg.height,
                145,
                75
              ),
            }),
          ],
        }),
      ]
    : [new Paragraph({ spacing: { before: 600, after: 600 }, children: [] })];

  const cellMargins = { top: 80, bottom: 80, left: 120, right: 120 };

  const textRun = (text: string, bold = false, size = 24) =>
    new TextRun({
      text,
      font: "Times New Roman",
      bold,
      size,
    });

  const mainTable = new Table({
    width: { size: 9940, type: WidthType.DXA },
    alignment: AlignmentType.CENTER,
    layout: TableLayoutType.FIXED,
    columnWidths: [1500, 260, 3650, 1050, 260, 3220],
    rows: [
      // Row 1: Tujuan : [destination] | Nama : [userName]
      new TableRow({
        children: [
          new TableCell({
            width: { size: 1500, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun("Tujuan")] })],
          }),
          new TableCell({
            width: { size: 260, type: WidthType.DXA },
            margins: { top: 80, bottom: 80, left: 40, right: 40 },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun(":")],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3650, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
              left: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun(data.destination)] })],
          }),
          new TableCell({
            width: { size: 1050, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun("Nama")] })],
          }),
          new TableCell({
            width: { size: 260, type: WidthType.DXA },
            margins: { top: 80, bottom: 80, left: 40, right: 40 },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun(":")],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3220, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
              left: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun(data.userName)] })],
          }),
        ],
      }),

      // Row 2: Tanggal Tugas : [formattedDate] | Tanda Tangan (span 3)
      new TableRow({
        children: [
          new TableCell({
            width: { size: 1500, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun("Tanggal Tugas")] })],
          }),
          new TableCell({
            width: { size: 260, type: WidthType.DXA },
            margins: { top: 80, bottom: 80, left: 40, right: 40 },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun(":")],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3650, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
              left: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun(formattedDate)] })],
          }),
          new TableCell({
            columnSpan: 3,
            width: { size: 4530, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_THIN,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun("Tanda Tangan")],
              }),
            ],
          }),
        ],
      }),

      // Row 3: Perihal : [perihal] | [Signature Box span 3]
      new TableRow({
        children: [
          new TableCell({
            width: { size: 1500, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun("Perihal")] })],
          }),
          new TableCell({
            width: { size: 260, type: WidthType.DXA },
            margins: { top: 80, bottom: 80, left: 40, right: 40 },
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun(":")],
              }),
            ],
          }),
          new TableCell({
            width: { size: 3650, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: {
              top: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
              left: NO_BORDER,
            },
            children: [new Paragraph({ children: [textRun(data.perihal)] })],
          }),
          new TableCell({
            columnSpan: 3,
            width: { size: 4530, type: WidthType.DXA },
            margins: cellMargins,
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_THIN,
            children: signatureCellChildren,
          }),
        ],
      }),

      // Row 4: Laporan Kegiatan Header
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 6,
            width: { size: 9940, type: WidthType.DXA },
            margins: { top: 100, bottom: 100, left: 120, right: 120 },
            verticalAlign: VerticalAlign.CENTER,
            borders: ALL_THIN,
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [textRun("Laporan Kegiatan", true, 24)],
              }),
            ],
          }),
        ],
      }),

      // Row 5: Narasi Laporan
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 6,
            width: { size: 9940, type: WidthType.DXA },
            margins: { top: 160, bottom: 160, left: 160, right: 160 },
            borders: ALL_THIN,
            children: reportParagraphs,
          }),
        ],
      }),

      // Row 6: Lampiran Foto
      new TableRow({
        children: [
          new TableCell({
            columnSpan: 6,
            width: { size: 9940, type: WidthType.DXA },
            margins: { top: 140, bottom: 140, left: 140, right: 140 },
            borders: ALL_THIN,
            children: [
              ...(data.teamFormType === "SPKRT_2027"
                ? [
                    new Paragraph({
                      spacing: { after: 100 },
                      children: [
                        textRun("DOKUMENTASI KEGIATAN LAPANGAN :", true, 22),
                      ],
                    }),
                  ]
                : []),
              ...photoChildren,
            ],
          }),
        ],
      }),
    ],
  });

  const lhpHeadingAndTable: (Paragraph | Table)[] = [
    new Paragraph({
      alignment: AlignmentType.CENTER,
      spacing: { after: 280 },
      children: [
        new TextRun({
          text: "LAPORAN PERJALANAN DINAS",
          font: "Times New Roman",
          bold: true,
          size: 28,
        }),
      ],
    }),
    mainTable,
  ];

  return {
    formattedDate,
    signatureImg,
    loadedPhotos,
    lhpHeadingAndTable,
  };
}

export async function generateLhpDocxBuffer(
  data: LhpDocumentData
): Promise<Buffer> {
  const { formattedDate, signatureImg, loadedPhotos, lhpHeadingAndTable } =
    await buildSingleLhpDocxElements(data);

  const children: (Paragraph | Table)[] = [];

  if (
    data.mode === "full" &&
    data.teamFormType === "SPKRT_2027" &&
    data.formData
  ) {
    const spkrtPages = await buildSpkrtFormPages(
      data,
      data.formData as Spkrt2027FormData,
      formattedDate,
      signatureImg,
      loadedPhotos
    );
    children.push(...spkrtPages);
  } else if (
    data.mode === "full" &&
    data.teamFormType === "CUSTOM_BUILDER" &&
    data.teamFormSchema &&
    data.formData
  ) {
    const customPages = await buildCustomBuilderFormPages(
      data,
      data.teamFormSchema,
      data.formData as CustomFormValues,
      formattedDate,
      signatureImg,
      loadedPhotos
    );
    children.push(...customPages);
  }

  children.push(...lhpHeadingAndTable);

  const doc = new Document({
    sections: [
      {
        properties: A4_SECTION_PROPS,
        children,
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}

async function mapWithConcurrency<T, R>(
  items: T[],
  limit: number,
  worker: (item: T, index: number) => Promise<R>
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let cursor = 0;
  const runners = Array.from(
    { length: Math.min(limit, Math.max(items.length, 1)) },
    async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx], idx);
      }
    }
  );
  await Promise.all(runners);
  return results;
}

/**
 * Menggabungkan banyak LHP (mode LHP Saja) ke dalam 1 file Word (.docx).
 * Setiap LHP otomatis berada di section/halaman A4 baru yang rapi dan utuh,
 * dengan pembatasan konkurensi unduh foto agar hemat RAM & koneksi Storage.
 */
export async function generateBatchLhpDocxBuffer(
  items: LhpDocumentData[]
): Promise<Buffer> {
  const imageCache: ImageCache = new Map();
  const sections = await mapWithConcurrency(items, 5, async (item) => {
    const { lhpHeadingAndTable } = await buildSingleLhpDocxElements(
      { ...item, mode: "lhp" },
      imageCache
    );
    return {
      properties: A4_SECTION_PROPS,
      children: lhpHeadingAndTable,
    };
  });

  const doc = new Document({ sections });
  return Buffer.from(await Packer.toBuffer(doc));
}
