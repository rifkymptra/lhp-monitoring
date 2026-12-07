import { NextResponse } from "next/server";
import { desc, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { lhpPhotos, lhps, teams } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { validateLhpDateForUser } from "@/lib/calendar-rules";

const createLhpSchema = z.object({
  teamId: z.string().uuid("Pilih tim/kegiatan"),
  taskDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tugas tidak valid"),
  destination: z.string().trim().min(2, "Tujuan wajib diisi").max(255),
  perihal: z.string().trim().min(3, "Perihal wajib diisi"),
  reportContent: z.string().default(""),
  formData: z.record(z.string(), z.unknown()).nullable().optional(),
  status: z.enum(["DRAFT", "FINAL"]).default("DRAFT"),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const rows = await db
    .select({
      id: lhps.id,
      teamId: lhps.teamId,
      teamCode: teams.code,
      teamName: teams.name,
      teamColor: teams.color,
      teamFormType: teams.formType,
      taskDate: lhps.taskDate,
      destination: lhps.destination,
      perihal: lhps.perihal,
      reportContent: lhps.reportContent,
      formData: lhps.formData,
      status: lhps.status,
      createdAt: lhps.createdAt,
      updatedAt: lhps.updatedAt,
    })
    .from(lhps)
    .innerJoin(teams, eq(lhps.teamId, teams.id))
    .where(eq(lhps.userId, currentUser.id))
    .orderBy(desc(lhps.taskDate), desc(lhps.createdAt));

  const lhpIds = rows.map((r) => r.id);
  const photos =
    lhpIds.length > 0
      ? await db
          .select()
          .from(lhpPhotos)
          .where(inArray(lhpPhotos.lhpId, lhpIds))
      : [];

  const photosByLhp = new Map<string, typeof photos>();
  for (const p of photos) {
    const arr = photosByLhp.get(p.lhpId) || [];
    arr.push(p);
    photosByLhp.set(p.lhpId, arr);
  }

  return NextResponse.json({
    lhps: rows.map((r) => ({
      ...r,
      photos: (photosByLhp.get(r.id) || []).sort(
        (a, b) => a.sortOrder - b.sortOrder
      ),
    })),
  });
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createLhpSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Pastikan aturan 1 hari = 1 LHP + blokir kalender Admin
    const check = await validateLhpDateForUser({
      userId: currentUser.id,
      taskDate: d.taskDate,
      teamId: d.teamId,
    });

    if (!check.allowed) {
      return NextResponse.json(
        {
          error: check.reason,
          conflictType: check.conflictType,
          existingLhpId: check.existingLhpId,
        },
        { status: 409 }
      );
    }

    const [created] = await db
      .insert(lhps)
      .values({
        userId: currentUser.id,
        teamId: d.teamId,
        taskDate: d.taskDate,
        destination: d.destination,
        perihal: d.perihal,
        reportContent: d.reportContent,
        formData: d.formData ?? null,
        status: d.status,
      })
      .returning();

    return NextResponse.json({ lhp: created }, { status: 201 });
  } catch (err: unknown) {
    console.error("Create LHP error:", err);
    const pgCode =
      typeof err === "object" && err !== null && "code" in err
        ? (err as { code?: string }).code
        : undefined;
    if (pgCode === "23505") {
      return NextResponse.json(
        {
          error:
            "Anda sudah memiliki LHP pada tanggal tersebut. 1 hari hanya diperbolehkan 1 LHP.",
        },
        { status: 409 }
      );
    }
    return NextResponse.json({ error: "Gagal menyimpan LHP" }, { status: 500 });
  }
}
