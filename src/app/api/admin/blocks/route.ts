import { NextResponse } from "next/server";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { calendarBlocks, teams, users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const createBlockSchema = z.object({
  title: z.string().trim().min(2, "Judul blokir wajib diisi").max(180),
  reason: z.string().trim().optional().nullable(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
  scope: z.enum(["GLOBAL", "TEAM", "USER"]),
  blockType: z.enum(["FULL_BLOCK", "TEAM_ONLY"]).default("FULL_BLOCK"),
  teamId: z.string().uuid().optional().nullable(),
  targetUserId: z.string().uuid().optional().nullable(),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const rows = await db
    .select({
      id: calendarBlocks.id,
      title: calendarBlocks.title,
      reason: calendarBlocks.reason,
      startDate: calendarBlocks.startDate,
      endDate: calendarBlocks.endDate,
      scope: calendarBlocks.scope,
      blockType: calendarBlocks.blockType,
      teamId: calendarBlocks.teamId,
      targetUserId: calendarBlocks.targetUserId,
      teamName: teams.name,
      teamCode: teams.code,
      targetUserName: users.name,
      createdAt: calendarBlocks.createdAt,
    })
    .from(calendarBlocks)
    .leftJoin(teams, eq(calendarBlocks.teamId, teams.id))
    .leftJoin(users, eq(calendarBlocks.targetUserId, users.id))
    .orderBy(desc(calendarBlocks.startDate));

  return NextResponse.json({ blocks: rows });
}

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = createBlockSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    if (d.endDate < d.startDate) {
      return NextResponse.json(
        { error: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai" },
        { status: 400 }
      );
    }

    if (d.scope === "TEAM" && !d.teamId) {
      return NextResponse.json(
        { error: "Pilih tim untuk blokir berscope Per Tim" },
        { status: 400 }
      );
    }

    if (d.scope === "USER" && !d.targetUserId) {
      return NextResponse.json(
        { error: "Pilih pegawai untuk blokir berscope Per Pegawai" },
        { status: 400 }
      );
    }

    if (d.blockType === "TEAM_ONLY" && !d.teamId) {
      return NextResponse.json(
        { error: "Pilih tim/kegiatan yang diizinkan untuk mode Khusus Kegiatan" },
        { status: 400 }
      );
    }

    const [created] = await db
      .insert(calendarBlocks)
      .values({
        title: d.title,
        reason: d.reason || null,
        startDate: d.startDate,
        endDate: d.endDate,
        scope: d.scope,
        blockType: d.blockType,
        teamId: d.teamId || null,
        targetUserId: d.scope === "USER" ? d.targetUserId || null : null,
        createdById: currentUser.id,
      })
      .returning();

    return NextResponse.json({ block: created }, { status: 201 });
  } catch (err) {
    console.error("Create block error:", err);
    return NextResponse.json(
      { error: "Gagal membuat blokir tanggal" },
      { status: 500 }
    );
  }
}
