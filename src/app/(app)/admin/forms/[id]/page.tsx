import { notFound, redirect } from "next/navigation";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { formTemplates, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { isValidUuid } from "@/lib/security";
import { FormBuilderWorkspace } from "@/components/FormBuilderWorkspace";
import type { CustomFormSchema } from "@/lib/custom-form";

export default async function EditFormTemplatePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    redirect("/dashboard");
  }

  const { id } = await params;
  if (!isValidUuid(id)) notFound();
  const [template] = await db
    .select()
    .from(formTemplates)
    .where(eq(formTemplates.id, id))
    .limit(1);

  if (!template) notFound();

  const usedByTeams = await db
    .select({
      id: teams.id,
      code: teams.code,
      name: teams.name,
    })
    .from(teams)
    .where(eq(teams.formTemplateId, id));

  return (
    <FormBuilderWorkspace
      templateId={template.id}
      initialName={template.name}
      initialDescription={template.description || ""}
      initialSchema={template.schema as CustomFormSchema}
      usedByTeams={usedByTeams}
    />
  );
}
