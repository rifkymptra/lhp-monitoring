import { asc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lhpPhotos, lhps, teams, users } from "@/db/schema";
import type { CurrentUser } from "@/lib/auth-user";
import type { LhpDocumentData } from "@/lib/lhp-docx";

export const MAX_BATCH_LHP = 25;

export const batchLhpRequestSchema = z.object({
  lhpIds: z
    .array(z.string().uuid("ID LHP tidak valid"))
    .min(1, "Pilih minimal 1 LHP untuk digabungkan")
    .max(
      MAX_BATCH_LHP,
      `Maksimal ${MAX_BATCH_LHP} LHP per sekali ekspor gabungan agar proses tetap cepat`
    ),
  label: z.string().trim().max(80).optional(),
});

export type BatchLoadResult =
  | {
      ok: true;
      items: LhpDocumentData[];
      suggestedBaseName: string;
    }
  | {
      ok: false;
      status: 400 | 403 | 404;
      error: string;
    };

/**
 * Memuat daftar LHP beserta fotonya dengan validasi RBAC ketat per LHP
 * dan mempertahankan urutan persis sesuai lhpIds yang dipilih pengguna.
 */
export async function loadAuthorizedBatchLhps(
  rawBody: unknown,
  currentUser: CurrentUser
): Promise<BatchLoadResult> {
  const parsed = batchLhpRequestSchema.safeParse(rawBody);
  if (!parsed.success) {
    return {
      ok: false,
      status: 400,
      error: parsed.error.issues[0]?.message || "Daftar LHP tidak valid",
    };
  }

  // Hilangkan duplikat ID sambil mempertahankan urutan
  const orderedUniqueIds = Array.from(new Set(parsed.data.lhpIds));

  const rows = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      teamId: lhps.teamId,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      userName: users.name,
      userNip: users.nip,
      signatureUrl: users.signatureUrl,
      teamCode: teams.code,
      teamName: teams.name,
      teamFormType: teams.formType,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .where(inArray(lhps.id, orderedUniqueIds));

  if (rows.length === 0) {
    return {
      ok: false,
      status: 404,
      error: "LHP yang dipilih tidak ditemukan",
    };
  }

  // Cek hak akses untuk SETIAP LHP yang diminta
  for (const row of rows) {
    const canAccess =
      row.userId === currentUser.id ||
      currentUser.role === "ADMIN" ||
      currentUser.role === "PIMPINAN" ||
      currentUser.ledTeamIds.includes(row.teamId);
    if (!canAccess) {
      return {
        ok: false,
        status: 403,
        error: "Anda tidak memiliki izin untuk mengekspor sebagian LHP yang dipilih",
      };
    }
  }

  const rowMap = new Map(rows.map((r) => [r.id, r]));
  const orderedRows = orderedUniqueIds
    .map((id) => rowMap.get(id))
    .filter((r): r is NonNullable<typeof r> => Boolean(r));

  const validIds = orderedRows.map((r) => r.id);
  const allPhotos = await db
    .select({
      lhpId: lhpPhotos.lhpId,
      imageUrl: lhpPhotos.imageUrl,
      caption: lhpPhotos.caption,
      locationLabel: lhpPhotos.locationLabel,
      capturedAt: lhpPhotos.capturedAt,
      sortOrder: lhpPhotos.sortOrder,
    })
    .from(lhpPhotos)
    .where(inArray(lhpPhotos.lhpId, validIds))
    .orderBy(asc(lhpPhotos.sortOrder), asc(lhpPhotos.createdAt));

  const photosByLhp = new Map<
    string,
    Array<{
      imageUrl: string;
      caption: string | null;
      locationLabel: string | null;
      capturedAt: Date | null;
    }>
  >();
  for (const p of allPhotos) {
    const arr = photosByLhp.get(p.lhpId) || [];
    arr.push({
      imageUrl: p.imageUrl,
      caption: p.caption,
      locationLabel: p.locationLabel,
      capturedAt: p.capturedAt,
    });
    photosByLhp.set(p.lhpId, arr);
  }

  const items: LhpDocumentData[] = orderedRows.map((row) => ({
    id: row.id,
    destination: row.destination,
    taskDate: row.taskDate,
    perihal: row.perihal,
    reportContent: row.reportContent,
    userName: row.userName,
    userNip: row.userNip,
    teamName: row.teamName,
    teamFormType: row.teamFormType,
    mode: "lhp",
    signatureUrl: row.signatureUrl,
    photos: photosByLhp.get(row.id) || [],
  }));

  const uniqueTeamCodes = Array.from(new Set(orderedRows.map((r) => r.teamCode)));
  const teamTag =
    uniqueTeamCodes.length === 1 ? uniqueTeamCodes[0] : "GABUNGAN";
  const safeLabel = parsed.data.label
    ? parsed.data.label.replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "")
    : "";
  const suggestedBaseName = safeLabel
    ? `REKAP_LHP_${safeLabel}_${items.length}LHP`
    : `REKAP_LHP_${teamTag}_${items.length}LHP`;

  return {
    ok: true,
    items,
    suggestedBaseName,
  };
}
