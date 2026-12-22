import React from "react";
import { registerStdFonts } from "pdfkit";
import HelveticaFont from "pdfkit/standard-fonts/Helvetica";
import HelveticaBoldFont from "pdfkit/standard-fonts/HelveticaBold";
import HelveticaObliqueFont from "pdfkit/standard-fonts/HelveticaOblique";
import HelveticaBoldObliqueFont from "pdfkit/standard-fonts/HelveticaBoldOblique";
import TimesRomanFont from "pdfkit/standard-fonts/TimesRoman";
import TimesBoldFont from "pdfkit/standard-fonts/TimesBold";
import TimesItalicFont from "pdfkit/standard-fonts/TimesItalic";
import TimesBoldItalicFont from "pdfkit/standard-fonts/TimesBoldItalic";
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";

// Daftarkan font standar pdfkit secara eksplisit agar tidak gagal di serverless Vercel
registerStdFonts(
  HelveticaFont,
  HelveticaBoldFont,
  HelveticaObliqueFont,
  HelveticaBoldObliqueFont,
  TimesRomanFont,
  TimesBoldFont,
  TimesItalicFont,
  TimesBoldItalicFont
);
import { fetchImageForDocument, type FetchedImage } from "@/lib/image-fetch";
import { formatPhotoStamp } from "@/lib/photo-stamp";
import { formatIndonesianDate } from "@/lib/utils";
import type { LhpDocumentData } from "@/lib/lhp-docx";
import {
  SPKRT_JENIS_PENGAWASAN,
  SPKRT_KOORDINASI_OPTIONS,
  SPKRT_KUNJUNGAN_OPTIONS,
  SPKRT_PENGAMATAN_OPTIONS,
  type Spkrt2027FormData,
} from "@/lib/spkrt-form";
import {
  formatCustomFieldAnswer,
  type CustomFormValues,
} from "@/lib/custom-form";

const styles = StyleSheet.create({
  formPage: {
    fontFamily: "Times-Roman",
    fontSize: 9.5,
    paddingTop: 28,
    paddingBottom: 24,
    paddingHorizontal: 40,
    color: "#000000",
  },
  lhpPage: {
    fontFamily: "Times-Roman",
    fontSize: 10.5,
    paddingTop: 28,
    paddingBottom: 22,
    paddingHorizontal: 42,
    color: "#000000",
  },
  title: {
    fontFamily: "Times-Bold",
    fontSize: 13.5,
    textAlign: "center",
    marginBottom: 10,
  },
  formHeaderRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 6,
  },
  bpsLogo: {
    width: 165,
    height: 36,
    objectFit: "contain",
  },
  spkrtLogo: {
    width: 54,
    height: 54,
    objectFit: "contain",
  },
  garutSub: {
    fontFamily: "Times-Bold",
    fontSize: 9.5,
    color: "#0f4c81",
    marginTop: 2,
  },
  formTitle: {
    fontFamily: "Times-Bold",
    fontSize: 10,
    textAlign: "center",
    marginBottom: 6,
  },
  table: {
    borderWidth: 1,
    borderColor: "#000000",
  },
  row: {
    flexDirection: "row",
    borderBottomWidth: 1,
    borderColor: "#000000",
  },
  fRow: {
    flexDirection: "row",
    borderBottomWidth: 0.8,
    borderColor: "#000000",
    fontSize: 9,
  },
  fRowLast: {
    flexDirection: "row",
    fontSize: 9,
  },
  fNo: {
    width: 24,
    borderRightWidth: 0.8,
    borderColor: "#000000",
    paddingVertical: 3.2,
    paddingHorizontal: 3,
    textAlign: "center",
    fontFamily: "Times-Bold",
  },
  fLabel: {
    width: 150,
    borderRightWidth: 0.8,
    borderColor: "#000000",
    paddingVertical: 3.2,
    paddingHorizontal: 4,
  },
  fVal: {
    flex: 1,
    paddingVertical: 3.2,
    paddingHorizontal: 5,
  },
  fOpt: {
    marginBottom: 1.5,
  },
  fOptBold: {
    fontFamily: "Times-Bold",
    marginBottom: 1.5,
  },
  signRow: {
    flexDirection: "row",
    marginTop: 22,
    fontSize: 10,
  },
  signCol: {
    width: "50%",
    alignItems: "center",
  },
  signSpace: {
    height: 54,
    justifyContent: "center",
    alignItems: "center",
  },
  leftGroup: {
    width: "54%",
    flexDirection: "row",
    borderRightWidth: 1,
    borderColor: "#000000",
    paddingVertical: 5,
    paddingHorizontal: 7,
    alignItems: "center",
  },
  rightGroup: {
    width: "46%",
    flexDirection: "row",
    paddingVertical: 5,
    paddingHorizontal: 7,
    alignItems: "center",
  },
  rightCentered: {
    width: "46%",
    paddingVertical: 5,
    paddingHorizontal: 7,
    alignItems: "center",
    justifyContent: "center",
  },
  labelLeft: {
    width: 74,
  },
  labelRight: {
    width: 44,
  },
  colon: {
    width: 10,
    textAlign: "center",
  },
  value: {
    flex: 1,
  },
  signatureBox: {
    width: "46%",
    minHeight: 58,
    padding: 4,
    alignItems: "center",
    justifyContent: "center",
  },
  signatureImg: {
    maxWidth: 118,
    maxHeight: 50,
    objectFit: "contain",
  },
  sectionHeader: {
    fontFamily: "Times-Bold",
    textAlign: "center",
    paddingVertical: 5,
    borderBottomWidth: 1,
    borderColor: "#000000",
  },
  narrativeBox: {
    paddingVertical: 7,
    paddingHorizontal: 9,
    minHeight: 110,
    borderBottomWidth: 1,
    borderColor: "#000000",
  },
  paragraph: {
    marginBottom: 3.5,
    lineHeight: 1.3,
    textAlign: "justify",
  },
  photoBox: {
    paddingVertical: 8,
    paddingHorizontal: 9,
    alignItems: "center",
  },
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    width: "100%",
  },
  photoCard: {
    width: "48.5%",
    marginBottom: 6,
    alignItems: "center",
  },
  photoStamp: {
    fontSize: 8,
    textAlign: "center",
    marginTop: 3,
    color: "#1f2937",
    lineHeight: 1.25,
  },
  caption: {
    fontSize: 8,
    fontStyle: "italic",
    textAlign: "center",
    marginTop: 1.5,
    color: "#444444",
  },
  emptyPhoto: {
    fontSize: 9.5,
    fontStyle: "italic",
    color: "#777777",
    paddingVertical: 20,
  },
});

export async function generateLhpPdfBuffer(
  data: LhpDocumentData
): Promise<Buffer> {
  const formattedDate = formatIndonesianDate(data.taskDate);
  const includeFullSpkrt =
    data.mode === "full" &&
    data.teamFormType === "SPKRT_2027" &&
    Boolean(data.formData);
  const includeFullCustom =
    data.mode === "full" &&
    data.teamFormType === "CUSTOM_BUILDER" &&
    Boolean(data.teamFormSchema && data.formData);

  const [signatureImg, bpsLogo, spkrtLogo] = await Promise.all([
    data.signatureUrl ? fetchImageForDocument(data.signatureUrl) : null,
    includeFullSpkrt || includeFullCustom
      ? fetchImageForDocument("/assets/spkrt/image1.jpeg")
      : null,
    includeFullSpkrt ? fetchImageForDocument("/assets/spkrt/image2.png") : null,
  ]);

  const loadedPhotos = (
    await Promise.all(
      data.photos.map(async (p) => {
        const fetched = await fetchImageForDocument(p.imageUrl);
        return fetched
          ? {
              dataUri: fetched.dataUri,
              caption: p.caption,
              stamp: formatPhotoStamp(p.locationLabel, p.capturedAt),
            }
          : null;
      })
    )
  ).filter((p): p is NonNullable<typeof p> => p !== null);

  const paragraphs = data.reportContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const form = includeFullSpkrt
    ? (data.formData as Spkrt2027FormData)
    : null;
  const customValues = includeFullCustom
    ? (data.formData as CustomFormValues)
    : null;
  const customSchema = includeFullCustom ? data.teamFormSchema : null;
  const visited = form ? form.kunjungan === 1 || form.kunjungan === 2 : false;
  const head = data.officeHead || {
    headOfficeTitle: "Kepala BPS Kabupaten Garut",
    headOfficeName: "Sidik Edi Sutopo, S.Si., M.Stat.",
    headOfficeNip: "19770526 199912 1 001",
  };

  /**
   * Render foto dengan tinggi FIXED agar tidak pernah mendorong border LHP ke halaman berikutnya!
   */
  const renderFixedPhotosView = (context: "lhp" | "form") => {
    if (loadedPhotos.length === 0) {
      return <Text style={styles.emptyPhoto}>(Belum ada foto dokumentasi)</Text>;
    }
    if (loadedPhotos.length === 1) {
      const fixedH = context === "lhp" ? 162 : 205;
      const fixedW = context === "lhp" ? 305 : 325;
      return (
        <View style={{ alignItems: "center" }}>
          <Image
            src={loadedPhotos[0].dataUri}
            style={{
              width: fixedW,
              height: fixedH,
              objectFit: "contain",
            }}
          />
          {loadedPhotos[0].stamp ? (
            <Text style={styles.photoStamp}>{loadedPhotos[0].stamp}</Text>
          ) : null}
          {loadedPhotos[0].caption ? (
            <Text style={styles.caption}>{loadedPhotos[0].caption}</Text>
          ) : null}
        </View>
      );
    }

    const gridH =
      context === "lhp"
        ? loadedPhotos.length <= 2
          ? 124
          : 88
        : loadedPhotos.length <= 2
          ? 152
          : 115;

    return (
      <View style={styles.photoGrid}>
        {loadedPhotos.map((photo, idx) => (
          <View key={idx} style={styles.photoCard} wrap={false}>
            <Image
              src={photo.dataUri}
              style={{
                width: "100%",
                height: gridH,
                objectFit: "contain",
              }}
            />
            {photo.stamp ? (
              <Text style={styles.photoStamp}>{photo.stamp}</Text>
            ) : null}
            {photo.caption ? (
              <Text style={styles.caption}>{photo.caption}</Text>
            ) : null}
          </View>
        ))}
      </View>
    );
  };

  const doc = (
    <Document title={`LHP - ${data.userName} - ${data.taskDate}`}>
      {/* HALAMAN 1: FORM PENGAWASAN SPKRT 2027 (P.1 s.d. P.20) */}
      {includeFullSpkrt && form ? (
        <Page size="A4" style={styles.formPage}>
          <View style={styles.formHeaderRow}>
            <View>
              {bpsLogo ? (
                <Image src={bpsLogo.dataUri} style={styles.bpsLogo} />
              ) : null}
              <Text style={styles.garutSub}>KABUPATEN GARUT</Text>
            </View>
            {spkrtLogo ? (
              <Image src={spkrtLogo.dataUri} style={styles.spkrtLogo} />
            ) : null}
          </View>

          <Text style={styles.formTitle}>
            FORM PENGAWASAN LAPANGAN SURVEI POLA KONSUMSI RUMAH TANGGA (SPKRT) 2027
          </Text>

          <View style={styles.table}>
            {[
              [
                "1",
                "Provinsi",
                `(${form.provinsiCode || "32"}) ${form.provinsiName || "JAWA BARAT"}`,
              ],
              [
                "2",
                "Kabupaten/Kota*)",
                `(${form.kabCode || "05"}) ${form.kabName || "GARUT"}`,
              ],
              [
                "3",
                "Kecamatan",
                form.kecName ? `(${form.kecCode || "---"}) ${form.kecName}` : "-",
              ],
              [
                "4",
                "Desa/Kelurahan*)",
                form.desaName
                  ? `(${form.desaCode || "---"}) ${form.desaName}`
                  : "-",
              ],
              [
                "5",
                "Nama & Kode SLS/Sub-SLS",
                [form.slsCode ? `[${form.slsCode}]` : "", form.slsName]
                  .filter(Boolean)
                  .join(" ") || "-",
              ],
              ["6", "Nomor Kode Sampel", form.sampleCode || "-"],
              [
                "7",
                "NURT Hasil Pemutakhiran",
                `a. Utama: ${form.nurtUtama || "-"}   |   b. Pengganti: ${form.nurtPengganti || "-"}`,
              ],
              ["8", "Nama Kepala Rumah Tangga", form.respondenName || "-"],
              ["9", "Alamat", form.alamat || "-"],
              ["10", "Kode Golongan", form.kodeGolongan || "-"],
              ["11", "Nama Pencacah (PPL)", form.pplName || "-"],
              ["12", "Nama Pengawas (PML)", form.pmlName || data.userName],
              ["13", "Tanggal Pengawasan", formattedDate],
            ].map(([no, lbl, val]) => (
              <View key={no} style={styles.fRow} wrap={false}>
                <Text style={styles.fNo}>{no}</Text>
                <Text style={styles.fLabel}>{lbl}</Text>
                <Text style={styles.fVal}>{val}</Text>
              </View>
            ))}

            {/* P.14 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>14</Text>
              <Text style={styles.fLabel}>Jenis Pengawasan</Text>
              <View style={styles.fVal}>
                {SPKRT_JENIS_PENGAWASAN.map((opt) => {
                  const sel = form.jenisPengawasan === opt.value;
                  return (
                    <Text
                      key={opt.value}
                      style={sel ? styles.fOptBold : styles.fOpt}
                    >
                      {sel ? "[v]" : "[ ]"} {opt.value}. {opt.label}
                    </Text>
                  );
                })}
              </View>
            </View>

            {/* P.15 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>15</Text>
              <Text style={styles.fLabel}>Koordinasi</Text>
              <View style={styles.fVal}>
                {SPKRT_KOORDINASI_OPTIONS.map((opt) => {
                  const sel = form.koordinasi === opt.value;
                  const extra =
                    sel && opt.value === 3 && form.koordinasiAlasan
                      ? ` (${form.koordinasiAlasan})`
                      : "";
                  return (
                    <Text
                      key={opt.value}
                      style={sel ? styles.fOptBold : styles.fOpt}
                    >
                      {sel ? "[v]" : "[ ]"} {opt.value}. {opt.formLabel}
                      {extra}
                    </Text>
                  );
                })}
              </View>
            </View>

            {/* P.16 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>16</Text>
              <Text style={styles.fLabel}>Kunjungan</Text>
              <View style={styles.fVal}>
                {SPKRT_KUNJUNGAN_OPTIONS.map((opt) => {
                  const sel = form.kunjungan === opt.value;
                  const extra =
                    sel && opt.value === 3 && form.kunjunganAlasan
                      ? ` (${form.kunjunganAlasan})`
                      : "";
                  return (
                    <Text
                      key={opt.value}
                      style={sel ? styles.fOptBold : styles.fOpt}
                    >
                      {sel ? "[v]" : "[ ]"} {opt.value}. {opt.formLabel}
                      {extra}
                    </Text>
                  );
                })}
              </View>
            </View>

            {/* P.17 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>17</Text>
              <Text style={styles.fLabel}>
                (Jika P.16 = 1 atau 2) Pengamatan Pencacahan &amp; Rekomendasi
              </Text>
              <View style={styles.fVal}>
                {visited ? (
                  <>
                    {SPKRT_PENGAMATAN_OPTIONS.map((opt) => {
                      const sel = form.pencacahan === opt.value;
                      return (
                        <Text
                          key={opt.value}
                          style={sel ? styles.fOptBold : styles.fOpt}
                        >
                          {sel ? "[v]" : "[ ]"} {opt.value}. {opt.label}
                        </Text>
                      );
                    })}
                    <Text style={{ marginTop: 2 }}>
                      Rekomendasi: {form.rekomendasiPencacahan || "-"}
                    </Text>
                  </>
                ) : (
                  <Text style={{ fontStyle: "italic", color: "#555" }}>
                    (Dilewati karena P.16 = 3 — Tidak berhasil kunjungan)
                  </Text>
                )}
              </View>
            </View>

            {/* P.18 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>18</Text>
              <Text style={styles.fLabel}>
                Pengamatan Pengisian Dokumen &amp; Rekomendasi
              </Text>
              <View style={styles.fVal}>
                {visited ? (
                  <>
                    {SPKRT_PENGAMATAN_OPTIONS.map((opt) => {
                      const sel = form.pengisianDokumen === opt.value;
                      return (
                        <Text
                          key={opt.value}
                          style={sel ? styles.fOptBold : styles.fOpt}
                        >
                          {sel ? "[v]" : "[ ]"} {opt.value}. {opt.label}
                        </Text>
                      );
                    })}
                    <Text style={{ marginTop: 2 }}>
                      Rekomendasi: {form.rekomendasiPengisian || "-"}
                    </Text>
                  </>
                ) : (
                  <Text style={{ fontStyle: "italic", color: "#555" }}>
                    (Dilewati karena P.16 = 3 — Tidak berhasil kunjungan)
                  </Text>
                )}
              </View>
            </View>

            {/* P.19 */}
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>19</Text>
              <Text style={styles.fLabel}>Kesimpulan Hasil Pengawasan</Text>
              <Text style={styles.fVal}>{form.kesimpulan || "-"}</Text>
            </View>

            {/* P.20 (Baris terakhir Halaman 1 — border bawah tertutup bersih oleh table) */}
            <View style={styles.fRowLast} wrap={false}>
              <Text style={styles.fNo}>20</Text>
              <Text style={styles.fLabel}>Saran Hasil Pengawasan</Text>
              <Text style={styles.fVal}>{form.saran || "-"}</Text>
            </View>
          </View>
        </Page>
      ) : null}

      {/* HALAMAN 2: DOKUMENTASI PENGAWASAN (P.21) + BLOK TANDA TANGAN */}
      {includeFullSpkrt && form ? (
        <Page size="A4" style={styles.formPage}>
          <View style={styles.table}>
            <View style={styles.fRowLast} wrap={false}>
              <Text style={styles.fNo}>21</Text>
              <Text style={styles.fLabel}>Dokumentasi Pengawasan</Text>
              <View
                style={{
                  ...styles.fVal,
                  alignItems: "center",
                  paddingVertical: 10,
                }}
              >
                {renderFixedPhotosView("form")}
              </View>
            </View>
          </View>

          <View style={styles.signRow} wrap={false}>
            <View style={styles.signCol}>
              <Text>Mengetahui,</Text>
              <Text>{head.headOfficeTitle}</Text>
              <View style={styles.signSpace} />
              <Text style={{ fontFamily: "Times-Bold" }}>
                {head.headOfficeName}
              </Text>
              <Text>NIP. {head.headOfficeNip}</Text>
            </View>

            <View style={styles.signCol}>
              <Text>Garut, {formattedDate}</Text>
              <Text>Pengawas,</Text>
              <View style={styles.signSpace}>
                {signatureImg ? (
                  <Image
                    src={signatureImg.dataUri}
                    style={styles.signatureImg}
                  />
                ) : null}
              </View>
              <Text style={{ fontFamily: "Times-Bold" }}>
                {form.pmlName || data.userName}
              </Text>
              {data.userNip ? <Text>NIP. {data.userNip}</Text> : null}
            </View>
          </View>
        </Page>
      ) : null}

      {/* HALAMAN FORM CUSTOM BUILDER (Hanya jika mode="full" & teamFormType="CUSTOM_BUILDER") */}
      {includeFullCustom && customSchema && customValues ? (
        <Page size="A4" style={styles.formPage}>
          <View style={styles.formHeaderRow}>
            <View>
              {bpsLogo ? (
                <Image src={bpsLogo.dataUri} style={styles.bpsLogo} />
              ) : null}
              <Text style={styles.garutSub}>KABUPATEN GARUT</Text>
            </View>
          </View>

          <Text style={styles.formTitle}>
            {customSchema.formTitle ||
              `FORM KEGIATAN ${data.teamName.toUpperCase()}`}
          </Text>

          <View style={styles.table}>
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>A</Text>
              <Text style={styles.fLabel}>Nama Petugas / Pengawas</Text>
              <Text style={styles.fVal}>{data.userName}</Text>
            </View>
            <View style={styles.fRow} wrap={false}>
              <Text style={styles.fNo}>B</Text>
              <Text style={styles.fLabel}>Tanggal Pelaksanaan</Text>
              <Text style={styles.fVal}>{formattedDate}</Text>
            </View>

            {customSchema.fields.map((field, idx) => (
              <View key={field.id} style={styles.fRow} wrap={false}>
                <Text style={styles.fNo}>{idx + 1}</Text>
                <Text style={styles.fLabel}>{field.label}</Text>
                <Text style={styles.fVal}>
                  {formatCustomFieldAnswer(field, customValues)}
                </Text>
              </View>
            ))}

            <View style={styles.fRowLast} wrap={false}>
              <Text style={styles.fNo}>{customSchema.fields.length + 1}</Text>
              <Text style={styles.fLabel}>Dokumentasi Kegiatan</Text>
              <View
                style={{
                  ...styles.fVal,
                  alignItems: "center",
                  paddingVertical: 8,
                }}
              >
                {renderFixedPhotosView("form")}
              </View>
            </View>
          </View>

          <View style={styles.signRow} wrap={false}>
            <View style={styles.signCol}>
              <Text>Mengetahui,</Text>
              <Text>{head.headOfficeTitle}</Text>
              <View style={styles.signSpace} />
              <Text style={{ fontFamily: "Times-Bold" }}>
                {head.headOfficeName}
              </Text>
              <Text>NIP. {head.headOfficeNip}</Text>
            </View>

            <View style={styles.signCol}>
              <Text>Garut, {formattedDate}</Text>
              <Text>Petugas / Pengawas,</Text>
              <View style={styles.signSpace}>
                {signatureImg ? (
                  <Image
                    src={signatureImg.dataUri}
                    style={styles.signatureImg}
                  />
                ) : null}
              </View>
              <Text style={{ fontFamily: "Times-Bold" }}>{data.userName}</Text>
              {data.userNip ? <Text>NIP. {data.userNip}</Text> : null}
            </View>
          </View>
        </Page>
      ) : null}

      {/* HALAMAN LHP (HALAMAN 3 / ATAU LHP SAJA — PAS 1 HALAMAN A4 UTUH!) */}
      <Page size="A4" style={styles.lhpPage}>
        <Text style={styles.title}>LAPORAN PERJALANAN DINAS</Text>

        <View style={styles.table}>
          {/* Row 1 */}
          <View style={styles.row}>
            <View style={styles.leftGroup}>
              <Text style={styles.labelLeft}>Tujuan</Text>
              <Text style={styles.colon}>:</Text>
              <Text style={styles.value}>{data.destination}</Text>
            </View>
            <View style={styles.rightGroup}>
              <Text style={styles.labelRight}>Nama</Text>
              <Text style={styles.colon}>:</Text>
              <Text style={styles.value}>{data.userName}</Text>
            </View>
          </View>

          {/* Row 2 */}
          <View style={styles.row}>
            <View style={styles.leftGroup}>
              <Text style={styles.labelLeft}>Tanggal Tugas</Text>
              <Text style={styles.colon}>:</Text>
              <Text style={styles.value}>{formattedDate}</Text>
            </View>
            <View style={styles.rightCentered}>
              <Text>Tanda Tangan</Text>
            </View>
          </View>

          {/* Row 3 */}
          <View style={styles.row}>
            <View style={styles.leftGroup}>
              <Text style={styles.labelLeft}>Perihal</Text>
              <Text style={styles.colon}>:</Text>
              <Text style={styles.value}>{data.perihal}</Text>
            </View>
            <View style={styles.signatureBox}>
              {signatureImg ? (
                <Image src={signatureImg.dataUri} style={styles.signatureImg} />
              ) : (
                <Text> </Text>
              )}
            </View>
          </View>

          {/* Row 4 */}
          <Text style={styles.sectionHeader}>Laporan Kegiatan</Text>

          {/* Row 5 */}
          <View style={styles.narrativeBox}>
            {paragraphs.length > 0 ? (
              paragraphs.map((p, idx) => (
                <Text key={idx} style={styles.paragraph}>
                  {p}
                </Text>
              ))
            ) : (
              <Text style={styles.paragraph}>-</Text>
            )}
          </View>

          {/* Row 6: Photos (Fixed size so it fits cleanly on 1 A4 page!) */}
          <View style={styles.photoBox} wrap={false}>
            {data.teamFormType === "SPKRT_2027" ? (
              <Text
                style={{
                  fontFamily: "Times-Bold",
                  fontSize: 9.5,
                  alignSelf: "flex-start",
                  marginBottom: 5,
                }}
              >
                DOKUMENTASI KEGIATAN LAPANGAN :
              </Text>
            ) : null}
            {renderFixedPhotosView("lhp")}
          </View>
        </View>
      </Page>
    </Document>
  );

  return Buffer.from(await renderToBuffer(doc));
}

type PdfImageCache = Map<string, Promise<FetchedImage | null>>;

function fetchCachedPdfImage(
  url: string,
  cache: PdfImageCache
): Promise<FetchedImage | null> {
  let pending = cache.get(url);
  if (!pending) {
    pending = fetchImageForDocument(url);
    cache.set(url, pending);
  }
  return pending;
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
 * Menggabungkan banyak LHP (mode LHP Saja) ke dalam 1 file PDF.
 * Setiap LHP menempati 1 halaman A4 utuh berurutan dengan cache tanda tangan & foto
 * serta pembatasan konkurensi unduh agar hemat RAM dan bebas timeout di Vercel.
 */
export async function generateBatchLhpPdfBuffer(
  items: LhpDocumentData[],
  title = "Rekap Gabungan LHP"
): Promise<Buffer> {
  const imageCache: PdfImageCache = new Map();

  const pages = await mapWithConcurrency(items, 5, async (data, itemIdx) => {
      const formattedDate = formatIndonesianDate(data.taskDate);
      const signatureImg = data.signatureUrl
        ? await fetchCachedPdfImage(data.signatureUrl, imageCache)
        : null;

      const loadedPhotos = (
        await Promise.all(
          data.photos.map(async (p) => {
            const fetched = await fetchCachedPdfImage(p.imageUrl, imageCache);
            return fetched
              ? {
                  dataUri: fetched.dataUri,
                  caption: p.caption,
                  stamp: formatPhotoStamp(p.locationLabel, p.capturedAt),
                }
              : null;
          })
        )
      ).filter((p): p is NonNullable<typeof p> => p !== null);

      const paragraphs = data.reportContent
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);

      const renderPhotos = () => {
        if (loadedPhotos.length === 0) {
          return (
            <Text style={styles.emptyPhoto}>(Belum ada foto dokumentasi)</Text>
          );
        }
        if (loadedPhotos.length === 1) {
          return (
            <View style={{ alignItems: "center" }}>
              <Image
                src={loadedPhotos[0].dataUri}
                style={{
                  width: 305,
                  height: 162,
                  objectFit: "contain",
                }}
              />
              {loadedPhotos[0].stamp ? (
                <Text style={styles.photoStamp}>{loadedPhotos[0].stamp}</Text>
              ) : null}
              {loadedPhotos[0].caption ? (
                <Text style={styles.caption}>{loadedPhotos[0].caption}</Text>
              ) : null}
            </View>
          );
        }

        const gridH = loadedPhotos.length <= 2 ? 124 : 88;
        return (
          <View style={styles.photoGrid}>
            {loadedPhotos.map((photo, idx) => (
              <View key={idx} style={styles.photoCard} wrap={false}>
                <Image
                  src={photo.dataUri}
                  style={{
                    width: "100%",
                    height: gridH,
                    objectFit: "contain",
                  }}
                />
                {photo.stamp ? (
                  <Text style={styles.photoStamp}>{photo.stamp}</Text>
                ) : null}
                {photo.caption ? (
                  <Text style={styles.caption}>{photo.caption}</Text>
                ) : null}
              </View>
            ))}
          </View>
        );
      };

      return (
        <Page key={data.id || String(itemIdx)} size="A4" style={styles.lhpPage}>
          <Text style={styles.title}>LAPORAN PERJALANAN DINAS</Text>

          <View style={styles.table}>
            <View style={styles.row}>
              <View style={styles.leftGroup}>
                <Text style={styles.labelLeft}>Tujuan</Text>
                <Text style={styles.colon}>:</Text>
                <Text style={styles.value}>{data.destination}</Text>
              </View>
              <View style={styles.rightGroup}>
                <Text style={styles.labelRight}>Nama</Text>
                <Text style={styles.colon}>:</Text>
                <Text style={styles.value}>{data.userName}</Text>
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.leftGroup}>
                <Text style={styles.labelLeft}>Tanggal Tugas</Text>
                <Text style={styles.colon}>:</Text>
                <Text style={styles.value}>{formattedDate}</Text>
              </View>
              <View style={styles.rightCentered}>
                <Text>Tanda Tangan</Text>
              </View>
            </View>

            <View style={styles.row}>
              <View style={styles.leftGroup}>
                <Text style={styles.labelLeft}>Perihal</Text>
                <Text style={styles.colon}>:</Text>
                <Text style={styles.value}>{data.perihal}</Text>
              </View>
              <View style={styles.signatureBox}>
                {signatureImg ? (
                  <Image
                    src={signatureImg.dataUri}
                    style={styles.signatureImg}
                  />
                ) : (
                  <Text> </Text>
                )}
              </View>
            </View>

            <Text style={styles.sectionHeader}>Laporan Kegiatan</Text>

            <View style={styles.narrativeBox}>
              {paragraphs.length > 0 ? (
                paragraphs.map((p, idx) => (
                  <Text key={idx} style={styles.paragraph}>
                    {p}
                  </Text>
                ))
              ) : (
                <Text style={styles.paragraph}>-</Text>
              )}
            </View>

            <View style={styles.photoBox} wrap={false}>
              {data.teamFormType === "SPKRT_2027" ? (
                <Text
                  style={{
                    fontFamily: "Times-Bold",
                    fontSize: 9.5,
                    alignSelf: "flex-start",
                    marginBottom: 5,
                  }}
                >
                  DOKUMENTASI KEGIATAN LAPANGAN :
                </Text>
              ) : null}
              {renderPhotos()}
            </View>
          </View>
        </Page>
      );
    });

  const doc = <Document title={title}>{pages}</Document>;
  return Buffer.from(await renderToBuffer(doc));
}
