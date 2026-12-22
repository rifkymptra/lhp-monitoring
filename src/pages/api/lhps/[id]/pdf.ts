import type { NextApiRequest, NextApiResponse } from "next";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { formTemplates, lhpPhotos, lhps, teams, users } from "@/db/schema";
import { SESSION_COOKIE_NAME } from "@/lib/session";
import { getUserFromSessionToken } from "@/lib/auth-user";
import { isValidUuid } from "@/lib/security";
import { generateLhpPdfBuffer } from "@/lib/lhp-pdf";
import { getOfficeHeadSettings } from "@/lib/settings";
import type { Spkrt2027FormData } from "@/lib/spkrt-form";
import type { CustomFormSchema, CustomFormValues } from "@/lib/custom-form";

/**
 * Pages Router API Route (bukan App Router `react-server`):
 * Menjamin @react-pdf/renderer berjalan di runtime React standar tanpa bentrok
 * dengan React Server Components (RSC) pada Next.js 15 di Vercel.
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const token = req.cookies[SESSION_COOKIE_NAME];
  const currentUser = await getUserFromSessionToken(token);
  if (!currentUser) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  const rawId = Array.isArray(req.query.id) ? req.query.id[0] : req.query.id;
  if (!isValidUuid(rawId)) {
    return res.status(400).json({ error: "ID LHP tidak valid" });
  }
  const id = rawId;

  const rawMode = Array.isArray(req.query.mode)
    ? req.query.mode[0]
    : req.query.mode;
  const mode = rawMode === "full" ? "full" : "lhp";

  const [row] = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      teamId: lhps.teamId,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      formData: lhps.formData,
      userName: users.name,
      userNip: users.nip,
      signatureUrl: users.signatureUrl,
      teamCode: teams.code,
      teamName: teams.name,
      teamFormType: teams.formType,
      linkedFormSchema: formTemplates.schema,
      legacyFormSchema: teams.formSchema,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .leftJoin(formTemplates, eq(teams.formTemplateId, formTemplates.id))
    .where(eq(lhps.id, id))
    .limit(1);

  if (!row) {
    return res.status(404).json({ error: "LHP tidak ditemukan" });
  }

  const canAccess =
    row.userId === currentUser.id ||
    currentUser.role === "ADMIN" ||
    currentUser.role === "PIMPINAN" ||
    currentUser.ledTeamIds.includes(row.teamId);

  if (!canAccess) {
    return res.status(403).json({ error: "Akses ditolak" });
  }

  try {
    const [photos, officeHead] = await Promise.all([
      db
        .select({
          imageUrl: lhpPhotos.imageUrl,
          caption: lhpPhotos.caption,
          locationLabel: lhpPhotos.locationLabel,
          capturedAt: lhpPhotos.capturedAt,
        })
        .from(lhpPhotos)
        .where(eq(lhpPhotos.lhpId, id))
        .orderBy(asc(lhpPhotos.sortOrder), asc(lhpPhotos.createdAt)),
      getOfficeHeadSettings(),
    ]);

    const buffer = await generateLhpPdfBuffer({
      id: row.id,
      destination: row.destination,
      taskDate: row.taskDate,
      perihal: row.perihal,
      reportContent: row.reportContent,
      userName: row.userName,
      userNip: row.userNip,
      teamName: row.teamName,
      teamFormType: row.teamFormType,
      teamFormSchema:
        ((row.linkedFormSchema ??
          row.legacyFormSchema) as CustomFormSchema | null) || null,
      formData:
        (row.formData as Spkrt2027FormData | CustomFormValues | null) || null,
      officeHead,
      mode,
      signatureUrl: row.signatureUrl,
      photos,
    });

    const prefix = mode === "full" ? "FORM_DAN_LHP" : "LHP";
    const safeName = `${prefix}_${row.teamCode}_${row.taskDate}_${row.userName.replace(/[^a-zA-Z0-9]+/g, "_")}.pdf`;

    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(buffer);
  } catch (err) {
    console.error("Generate PDF error:", err);
    return res.status(500).json({
      error: "Gagal menghasilkan dokumen PDF. Silakan coba lagi.",
    });
  }
}
