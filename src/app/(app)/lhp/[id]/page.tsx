import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { formTemplates, lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";
import { LhpEditor } from "@/components/LhpEditor";
import type { Spkrt2027FormData } from "@/lib/spkrt-form";
import type { CustomFormSchema, CustomFormValues } from "@/lib/custom-form";

export default async function EditLhpPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ saved?: string }>;
}) {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/login");

  const [{ id }, sp] = await Promise.all([params, searchParams]);
  if (!isValidUuid(id)) notFound();
  const [row] = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      userName: users.name,
      teamId: lhps.teamId,
      teamFormType: teams.formType,
      linkedFormSchema: formTemplates.schema,
      legacyFormSchema: teams.formSchema,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      formData: lhps.formData,
      status: lhps.status,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .leftJoin(formTemplates, eq(teams.formTemplateId, formTemplates.id))
    .where(eq(lhps.id, id))
    .limit(1);

  if (!row) notFound();

  const isOwner = row.userId === currentUser.id;
  const canView =
    isOwner ||
    currentUser.role === "ADMIN" ||
    currentUser.role === "PIMPINAN" ||
    currentUser.ledTeamIds.includes(row.teamId);

  if (!canView) redirect("/dashboard");

  const photos = await db
    .select()
    .from(lhpPhotos)
    .where(eq(lhpPhotos.lhpId, id))
    .orderBy(asc(lhpPhotos.sortOrder), asc(lhpPhotos.createdAt));

  return (
    <LhpEditor
      readOnly={!isOwner && currentUser.role !== "ADMIN"}
      showGpsInfo={currentUser.canMonitor && !isOwner}
      justSaved={
        sp.saved === "final"
          ? "FINAL"
          : sp.saved === "draft"
            ? "DRAFT"
            : undefined
      }
      initialLhp={{
        ...row,
        teamFormSchema:
          ((row.linkedFormSchema ?? row.legacyFormSchema) as CustomFormSchema | null) ||
          null,
        formData:
          (row.formData as Spkrt2027FormData | CustomFormValues | null) || null,
        photos: photos.map((p) => ({
          ...p,
          capturedAt: p.capturedAt ? p.capturedAt.toISOString() : null,
        })),
      }}
    />
  );
}
