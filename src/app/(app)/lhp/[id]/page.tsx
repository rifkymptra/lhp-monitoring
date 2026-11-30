import { notFound, redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { lhpPhotos, lhps, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { LhpEditor } from "@/components/LhpEditor";

export default async function EditLhpPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const currentUser = await getCurrentUser();
  if (!currentUser) redirect("/login");

  const { id } = await params;
  const [row] = await db
    .select({
      id: lhps.id,
      userId: lhps.userId,
      userName: users.name,
      teamId: lhps.teamId,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      status: lhps.status,
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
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
      initialLhp={{
        ...row,
        photos: photos.map((p) => ({
          ...p,
          capturedAt: p.capturedAt ? p.capturedAt.toISOString() : null,
        })),
      }}
    />
  );
}
