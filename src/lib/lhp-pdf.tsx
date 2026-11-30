import React from "react";
import {
  Document,
  Image,
  Page,
  StyleSheet,
  Text,
  View,
  renderToBuffer,
} from "@react-pdf/renderer";
import { fetchImageForDocument } from "@/lib/image-fetch";
import { formatIndonesianDate } from "@/lib/utils";
import type { LhpDocumentData } from "@/lib/lhp-docx";

const styles = StyleSheet.create({
  page: {
    fontFamily: "Times-Roman",
    fontSize: 11,
    paddingTop: 44,
    paddingBottom: 34,
    paddingHorizontal: 46,
    color: "#000000",
  },
  title: {
    fontFamily: "Times-Bold",
    fontSize: 14,
    textAlign: "center",
    marginBottom: 16,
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
  rowLast: {
    flexDirection: "row",
  },
  leftGroup: {
    width: "54%",
    flexDirection: "row",
    borderRightWidth: 1,
    borderColor: "#000000",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  rightGroup: {
    width: "46%",
    flexDirection: "row",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
  },
  rightCentered: {
    width: "46%",
    paddingVertical: 6,
    paddingHorizontal: 8,
    alignItems: "center",
    justifyContent: "center",
  },
  labelLeft: {
    width: 78,
  },
  labelRight: {
    width: 46,
  },
  colon: {
    width: 12,
    textAlign: "center",
  },
  value: {
    flex: 1,
  },
  signatureBox: {
    width: "46%",
    minHeight: 74,
    padding: 6,
    alignItems: "center",
    justifyContent: "center",
  },
  signatureImg: {
    maxWidth: 130,
    maxHeight: 62,
    objectFit: "contain",
  },
  sectionHeader: {
    fontFamily: "Times-Bold",
    textAlign: "center",
    paddingVertical: 7,
    borderBottomWidth: 1,
    borderColor: "#000000",
  },
  narrativeBox: {
    padding: 10,
    minHeight: 160,
    borderBottomWidth: 1,
    borderColor: "#000000",
  },
  paragraph: {
    marginBottom: 7,
    lineHeight: 1.45,
    textAlign: "justify",
  },
  photoBox: {
    padding: 10,
    alignItems: "center",
  },
  singlePhoto: {
    maxWidth: 380,
    maxHeight: 230,
    objectFit: "contain",
  },
  photoGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "space-between",
    width: "100%",
  },
  photoCard: {
    width: "48.5%",
    marginBottom: 8,
    alignItems: "center",
  },
  gridPhoto: {
    width: "100%",
    height: 155,
    objectFit: "contain",
  },
  caption: {
    fontSize: 9,
    fontStyle: "italic",
    textAlign: "center",
    marginTop: 4,
    color: "#333333",
  },
  emptyPhoto: {
    fontSize: 10,
    fontStyle: "italic",
    color: "#777777",
    paddingVertical: 30,
  },
});

export async function generateLhpPdfBuffer(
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
        return fetched ? { dataUri: fetched.dataUri, caption: p.caption } : null;
      })
    )
  ).filter((p): p is NonNullable<typeof p> => p !== null);

  const paragraphs = data.reportContent
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const doc = (
    <Document title={`LHP - ${data.userName} - ${data.taskDate}`}>
      <Page size="A4" style={styles.page}>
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

          {/* Row 6: Photos */}
          <View style={styles.photoBox}>
            {loadedPhotos.length === 0 ? (
              <Text style={styles.emptyPhoto}>
                (Belum ada foto dokumentasi)
              </Text>
            ) : loadedPhotos.length === 1 ? (
              <View style={{ alignItems: "center" }}>
                <Image
                  src={loadedPhotos[0].dataUri}
                  style={styles.singlePhoto}
                />
                {loadedPhotos[0].caption ? (
                  <Text style={styles.caption}>{loadedPhotos[0].caption}</Text>
                ) : null}
              </View>
            ) : (
              <View style={styles.photoGrid}>
                {loadedPhotos.map((photo, idx) => (
                  <View key={idx} style={styles.photoCard} wrap={false}>
                    <Image src={photo.dataUri} style={styles.gridPhoto} />
                    {photo.caption ? (
                      <Text style={styles.caption}>{photo.caption}</Text>
                    ) : null}
                  </View>
                ))}
              </View>
            )}
          </View>
        </View>
      </Page>
    </Document>
  );

  return Buffer.from(await renderToBuffer(doc));
}
