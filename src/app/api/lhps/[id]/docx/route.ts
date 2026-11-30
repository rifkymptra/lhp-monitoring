import { NextResponse } from "next/server";
import { asc, eq } from "drizzle-orm";
import { db } from "@/db";
import { lhpPhotos, lhps, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { generateLhpDocxBuffer } from "@/lib/lhp-docx";

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { id } = await context.params;
  const [row] = await db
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
    })
    .from(lhps)
    .innerJoin(users, eq(lhps.userId, users.id))
    .innerJoin(teams, eq(lhps.teamId, teams.id))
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

  const photos = await db
    .select({
      imageUrl: lhpPhotos.imageUrl,
      caption: lhpPhotos.caption,
    })
    .from(lhpPhotos)
    .where(eq(lhpPhotos.lhpId, id))
    .orderBy(asc(lhpPhotos.sortOrder), asc(lhpPhotos.createdAt));

  const buffer = await generateLhpDocxBuffer({
    id: row.id,
    destination: row.destination,
    taskDate: row.taskDate,
    perihal: row.perihal,
    reportContent: row.reportContent,
    userName: row.userName,
    userNip: row.userNip,
    teamName: row.teamName,
    signatureUrl: row.signatureUrl,
    photos,
  });

  const safeName = `LHP_${row.teamCode}_${row.taskDate}_${row.userName.replace(/[^a-zA-Z0-9]+/g, "_")}.docx`;

  return new NextResponse(new Uint8Array(buffer), {
    status: 200,
    headers: {
      "Content-Type":
        "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
      "Content-Disposition": `attachment; filename="${safeName}"`,
    },
  });
}
