import {
  AlignmentType,
  BorderStyle,
  Document,
  ImageRun,
  Packer,
  Paragraph,
  Table,
  TableCell,
  TableLayoutType,
  TableRow,
  TextRun,
  VerticalAlign,
  WidthType,
} from "docx";
import { fetchImageForDocument, fitDimensions } from "@/lib/image-fetch";
import { formatIndonesianDate } from "@/lib/utils";

export interface LhpDocumentData {
  id: string;
  destination: string;
  taskDate: string;
  perihal: string;
  reportContent: string;
  userName: string;
  userNip?: string | null;
  teamName: string;
  signatureUrl?: string | null;
  photos: Array<{
    imageUrl: string;
    caption?: string | null;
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

export async function generateLhpDocxBuffer(
  data: LhpDocumentData
): Promise<Buffer> {
  const formattedDate = formatIndonesianDate(data.taskDate);
  const signatureImg = data.signatureUrl
    ? await fetchImageForDocument(data.signatureUrl)
    : null;

  const loadedPhotos = (
    await Promise.all(
      data.photos.map(async (p) => {
        const fetched = await fetchImageForDocument(p.imageUrl);
        return fetched ? { ...fetched, caption: p.caption } : null;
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
              spacing: { after: 140, line: 276 },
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

  // Build Photo Section inside the bottom table cell
  const photoChildren: (Paragraph | Table)[] = [];
  if (loadedPhotos.length === 1) {
    const p = loadedPhotos[0];
    const dims = fitDimensions(p.width, p.height, 440, 270);
    photoChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 120, after: 80 },
        children: [
          new ImageRun({
            data: p.buffer,
            type: p.type,
            transformation: { width: dims.width, height: dims.height },
          }),
        ],
      })
    );
    if (p.caption) {
      photoChildren.push(
        new Paragraph({
          alignment: AlignmentType.CENTER,
          spacing: { after: 100 },
          children: [
            new TextRun({
              text: p.caption,
              font: "Times New Roman",
              size: 20,
              italics: true,
            }),
          ],
        })
      );
    }
  } else if (loadedPhotos.length > 1) {
    // Grid 2 kolom rapi di dalam cell dokumentasi
    const photoRows: TableRow[] = [];
    for (let i = 0; i < loadedPhotos.length; i += 2) {
      const left = loadedPhotos[i];
      const right = loadedPhotos[i + 1];

      const makePhotoCell = (item: (typeof loadedPhotos)[number] | undefined) => {
        if (!item) {
          return new TableCell({
            width: { size: 4700, type: WidthType.DXA },
            borders: {
              top: NO_BORDER,
              bottom: NO_BORDER,
              left: NO_BORDER,
              right: NO_BORDER,
            },
            children: [new Paragraph({})],
          });
        }
        const dims = fitDimensions(item.width, item.height, 250, 185);
        const cellChildren: Paragraph[] = [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { before: 80, after: 40 },
            children: [
              new ImageRun({
                data: item.buffer,
                type: item.type,
                transformation: { width: dims.width, height: dims.height },
              }),
            ],
          }),
        ];
        if (item.caption) {
          cellChildren.push(
            new Paragraph({
              alignment: AlignmentType.CENTER,
              spacing: { after: 60 },
              children: [
                new TextRun({
                  text: item.caption,
                  font: "Times New Roman",
                  size: 18,
                  italics: true,
                }),
              ],
            })
          );
        }
        return new TableCell({
          width: { size: 4700, type: WidthType.DXA },
          verticalAlign: VerticalAlign.CENTER,
          borders: {
            top: NO_BORDER,
            bottom: NO_BORDER,
            left: NO_BORDER,
            right: NO_BORDER,
          },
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
        width: { size: 9400, type: WidthType.DXA },
        alignment: AlignmentType.CENTER,
        layout: TableLayoutType.FIXED,
        rows: photoRows,
      })
    );
  } else {
    photoChildren.push(
      new Paragraph({
        alignment: AlignmentType.CENTER,
        spacing: { before: 400, after: 400 },
        children: [
          new TextRun({
            text: "(Belum ada foto dokumentasi)",
            font: "Times New Roman",
            size: 20,
            color: "888888",
            italics: true,
          }),
        ],
      })
    );
  }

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

  // Main table matching LHP TF SE2026.docx (6 logical columns totaling ~9940 dxa)
  // Col widths: 1500 | 260 | 3650 | 1050 | 260 | 3220 = 9940 dxa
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
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
            },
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
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
            },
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
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
            },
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
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
            },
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
            borders: {
              top: THIN_BORDER,
              left: THIN_BORDER,
              bottom: THIN_BORDER,
              right: THIN_BORDER,
            },
            children: photoChildren,
          }),
        ],
      }),
    ],
  });

  const doc = new Document({
    sections: [
      {
        properties: {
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
        },
        children: [
          new Paragraph({
            alignment: AlignmentType.CENTER,
            spacing: { after: 280 },
            children: [
              new TextRun({
                text: "LAPORAN PERJALANAN DINAS",
                font: "Times New Roman",
                bold: true,
                size: 28, // 14pt
              }),
            ],
          }),
          mainTable,
        ],
      },
    ],
  });

  return Buffer.from(await Packer.toBuffer(doc));
}
