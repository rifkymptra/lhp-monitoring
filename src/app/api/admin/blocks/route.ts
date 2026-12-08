import { NextResponse } from "next/server";
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  calendarBlocks,
  calendarBlockUsers,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";

const createBlockSchema = z.object({
  title: z.string().trim().min(2, "Judul kegiatan/peringatan wajib diisi").max(180),
  reason: z.string().trim().optional().nullable(),
  startDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
  endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
  scope: z.enum(["GLOBAL", "TEAM", "USER"]),
  blockType: z.enum(["FULL_BLOCK", "TEAM_ONLY"]).default("FULL_BLOCK"),
  teamId: z.string().uuid().optional().nullable(),
  targetUserId: z.string().uuid().optional().nullable(),
  targetUserIds: z.array(z.string().uuid()).optional(),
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
    .orderBy(desc(calendarBlocks.startDate), desc(calendarBlocks.createdAt));

  const blockIds = rows.map((r) => r.id);
  const blockUsers =
    blockIds.length > 0
      ? await db
          .select({
            blockId: calendarBlockUsers.blockId,
            userId: users.id,
            name: users.name,
            username: users.username,
          })
          .from(calendarBlockUsers)
          .innerJoin(users, eq(calendarBlockUsers.userId, users.id))
          .where(inArray(calendarBlockUsers.blockId, blockIds))
      : [];

  const usersByBlock = new Map<
    string,
    Array<{ id: string; name: string; username: string }>
  >();
  for (const bu of blockUsers) {
    const arr = usersByBlock.get(bu.blockId) || [];
    arr.push({ id: bu.userId, name: bu.name, username: bu.username });
    usersByBlock.set(bu.blockId, arr);
  }

  return NextResponse.json({
    blocks: rows.map((r) => {
      const targetUsers = usersByBlock.get(r.id) || [];
      if (targetUsers.length === 0 && r.targetUserId && r.targetUserName) {
        targetUsers.push({
          id: r.targetUserId,
          name: r.targetUserName,
          username: "",
        });
      }
      return {
        ...r,
        targetUsers,
      };
    }),
  });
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
        { error: "Pilih tim untuk penandaan berscope Per Tim" },
        { status: 400 }
      );
    }

    // Gabungkan targetUserIds dan targetUserId (kompatibel lama & baru)
    const uniqueTargetUserIds = Array.from(
      new Set([
        ...(d.targetUserIds || []),
        ...(d.targetUserId ? [d.targetUserId] : []),
      ])
    );

    if (d.scope === "USER" && uniqueTargetUserIds.length === 0) {
      return NextResponse.json(
        { error: "Pilih minimal 1 pegawai untuk penandaan berscope Per Pegawai" },
        { status: 400 }
      );
    }

    if (d.blockType === "TEAM_ONLY" && !d.teamId) {
      return NextResponse.json(
        { error: "Pilih tim/kegiatan prioritas" },
        { status: 400 }
      );
    }

    // Proteksi anti-double-submit di server (cegah duplikasi dalam 10 detik terakhir)
    const tenSecondsAgo = new Date(Date.now() - 10_000);
    const recentDuplicates = await db
      .select()
      .from(calendarBlocks)
      .where(
        and(
          eq(calendarBlocks.title, d.title),
          eq(calendarBlocks.startDate, d.startDate),
          eq(calendarBlocks.endDate, d.endDate),
          eq(calendarBlocks.scope, d.scope),
          eq(calendarBlocks.blockType, d.blockType),
          eq(calendarBlocks.createdById, currentUser.id),
          gte(calendarBlocks.createdAt, tenSecondsAgo)
        )
      )
      .limit(1);

    if (recentDuplicates.length > 0) {
      return NextResponse.json(
        { block: recentDuplicates[0], deduplicated: true },
        { status: 200 }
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
        targetUserId:
          d.scope === "USER" && uniqueTargetUserIds.length === 1
            ? uniqueTargetUserIds[0]
            : null,
        createdById: currentUser.id,
      })
      .returning();

    if (d.scope === "USER" && uniqueTargetUserIds.length > 0) {
      await db
        .insert(calendarBlockUsers)
        .values(
          uniqueTargetUserIds.map((uid) => ({
            blockId: created.id,
            userId: uid,
          }))
        )
        .onConflictDoNothing();
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "BLOCK_CREATE",
      targetType: "calendar_block",
      targetId: created.id,
      details: {
        title: created.title,
        startDate: created.startDate,
        endDate: created.endDate,
        scope: created.scope,
      },
      req,
    });

    return NextResponse.json({ block: created }, { status: 201 });
  } catch (err) {
    console.error("Create block error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan penandaan tanggal" },
      { status: 500 }
    );
  }
}
