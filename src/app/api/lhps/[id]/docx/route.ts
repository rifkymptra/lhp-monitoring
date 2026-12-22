import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { formTemplates, lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";
import { generateLhpDocxBuffer } from "@/lib/lhp-docx";
import { getOfficeHeadSettings } from "@/lib/settings";
import type { Spkrt2027FormData } from "@/lib/spkrt-form";
import type { CustomFormSchema, CustomFormValues } from "@/lib/custom-form";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
  }
  const { searchParams } = new URL(req.url);
  const mode = searchParams.get("mode") === "full" ? "full" : "lhp";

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
    return NextResponse.json({ error: "LHP tidak ditemukan" }, { status: 404 });
  }

  const canAccess =
    row.userId === currentUser.id ||
    currentUser.role === "ADMIN" ||
    currentUser.role === "PIMPINAN" ||
    currentUser.ledTeamIds.includes(row.teamId);

  if (!canAccess) {
    return NextResponse.json({ error: "Akses ditolak" }, { status: 403 });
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

    const buffer = await generateLhpDocxBuffer({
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
    const safeName = `${prefix}_${row.teamCode}_${row.taskDate}_${row.userName.replace(/[^a-zA-Z0-9]+/g, "_")}.docx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Generate DOCX error:", err);
    return NextResponse.json(
      { error: "Gagal menghasilkan dokumen Word. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
