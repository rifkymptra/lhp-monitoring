import { NextResponse } from "next/server";
import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  calendarPlans,
  lhps,
  teamAllocations,
  teams,
  users,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const createPlanSchema = z.object({
  teamId: z.string().uuid("Pilih tim/kegiatan terlebih dahulu"),
  planDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Format tanggal tidak valid"),
  note: z.string().trim().max(255).optional().nullable(),
  allocationId: z.string().uuid().optional().nullable(),
  userIds: z.array(z.string().uuid()).optional(),
  overwriteExistingPlan: z.boolean().optional().default(false),
});

/**
 * POST /api/calendar/plans
 * Menandai tanggal rencana LHP pada kalender:
 * - Pegawai dapat menandai untuk diri sendiri.
 * - Ketua Tim (untuk tim yang dipimpin) & Admin dapat menandai untuk 1 atau banyak pegawai sekaligus.
 */
export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createPlanSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;

    // Pastikan tim ada & aktif
    const [targetTeam] = await db
      .select({ id: teams.id, name: teams.name, code: teams.code, isActive: teams.isActive })
      .from(teams)
      .where(eq(teams.id, d.teamId))
      .limit(1);

    if (!targetTeam || !targetTeam.isActive) {
      return NextResponse.json(
        { error: "Tim/kegiatan tidak ditemukan atau sudah dinonaktifkan" },
        { status: 400 }
      );
    }

    // Validasi allocationId bila disertakan
    if (d.allocationId) {
      const [alloc] = await db
        .select({ id: teamAllocations.id, teamId: teamAllocations.teamId })
        .from(teamAllocations)
        .where(eq(teamAllocations.id, d.allocationId))
        .limit(1);
      if (!alloc || alloc.teamId !== d.teamId) {
        return NextResponse.json(
          { error: "Alokasi kegiatan tidak sesuai dengan tim yang dipilih" },
          { status: 400 }
        );
      }
    }

    const requestedUserIds =
      d.userIds && d.userIds.length > 0
        ? Array.from(new Set(d.userIds))
        : [currentUser.id];

    const isAssigningOthers = requestedUserIds.some(
      (uid) => uid !== currentUser.id
    );

    if (isAssigningOthers) {
      const canManageTeam =
        currentUser.role === "ADMIN" ||
        currentUser.ledTeamIds.includes(d.teamId);
      if (!canManageTeam) {
        return NextResponse.json(
          {
            error:
              "Hanya Admin atau Ketua Tim terkait yang dapat menetapkan tanggal untuk anggota lain",
          },
          { status: 403 }
        );
      }
    } else {
      // Penandaan pribadi: pastikan user terdaftar pada tim tersebut (kecuali Admin / belum punya tim)
      if (
        currentUser.role !== "ADMIN" &&
        currentUser.teams.length > 0 &&
        !currentUser.teams.some((t) => t.teamId === d.teamId)
      ) {
        return NextResponse.json(
          { error: "Anda tidak terdaftar pada tim/kegiatan tersebut" },
          { status: 403 }
        );
      }
    }

    // Cek LHP & rencana yang sudah ada pada tanggal tsb untuk seluruh target user
    const [targetUsers, existingLhps, existingPlans] = await Promise.all([
      db
        .select({ id: users.id, name: users.name, isActive: users.isActive })
        .from(users)
        .where(inArray(users.id, requestedUserIds)),
      db
        .select({
          userId: lhps.userId,
          teamCode: teams.code,
        })
        .from(lhps)
        .innerJoin(teams, eq(lhps.teamId, teams.id))
        .where(
          and(
            inArray(lhps.userId, requestedUserIds),
            eq(lhps.taskDate, d.planDate)
          )
        ),
      db
        .select({
          id: calendarPlans.id,
          userId: calendarPlans.userId,
          teamId: calendarPlans.teamId,
          teamCode: teams.code,
        })
        .from(calendarPlans)
        .innerJoin(teams, eq(calendarPlans.teamId, teams.id))
        .where(
          and(
            inArray(calendarPlans.userId, requestedUserIds),
            eq(calendarPlans.planDate, d.planDate)
          )
        ),
    ]);

    const activeUserMap = new Map(
      targetUsers.filter((u) => u.isActive).map((u) => [u.id, u.name])
    );
    const lhpByUser = new Map(existingLhps.map((l) => [l.userId, l]));
    const planByUser = new Map(existingPlans.map((p) => [p.userId, p]));

    // Mode pribadi (1 orang): kembalikan error 409 yang jelas bila sudah ada LHP
    if (!isAssigningOthers) {
      const uid = currentUser.id;
      const existingLhp = lhpByUser.get(uid);
      if (existingLhp) {
        return NextResponse.json(
          {
            error: `Tanggal ini sudah memiliki LHP (${existingLhp.teamCode}). 1 hari hanya diperbolehkan 1 LHP.`,
          },
          { status: 409 }
        );
      }

      const existingPlan = planByUser.get(uid);
      if (existingPlan) {
        const [updated] = await db
          .update(calendarPlans)
          .set({
            teamId: d.teamId,
            note: d.note || null,
            allocationId: d.allocationId ?? null,
            createdById: currentUser.id,
            updatedAt: new Date(),
          })
          .where(eq(calendarPlans.id, existingPlan.id))
          .returning();

        return NextResponse.json({
          plan: updated,
          updated: true,
        });
      }

      const [created] = await db
        .insert(calendarPlans)
        .values({
          userId: uid,
          teamId: d.teamId,
          planDate: d.planDate,
          note: d.note || null,
          allocationId: d.allocationId ?? null,
          createdById: currentUser.id,
        })
        .returning();

      return NextResponse.json({ plan: created, created: true }, { status: 201 });
    }

    // Mode penugasan oleh Ketua Tim / Admin (1 atau banyak anggota)
    const skippedWithLhp: Array<{ userId: string; name: string; teamCode: string }> = [];
    const skippedWithOtherPlan: Array<{ userId: string; name: string; teamCode: string }> = [];
    const toInsert: string[] = [];
    const toUpdateIds: Array<{ planId: string; userId: string }> = [];

    for (const uid of requestedUserIds) {
      const userName = activeUserMap.get(uid);
      if (!userName) continue;

      const existingLhp = lhpByUser.get(uid);
      if (existingLhp) {
        skippedWithLhp.push({
          userId: uid,
          name: userName,
          teamCode: existingLhp.teamCode,
        });
        continue;
      }

      const existingPlan = planByUser.get(uid);
      if (existingPlan) {
        if (existingPlan.teamId !== d.teamId && !d.overwriteExistingPlan) {
          skippedWithOtherPlan.push({
            userId: uid,
            name: userName,
            teamCode: existingPlan.teamCode,
          });
          continue;
        }
        toUpdateIds.push({ planId: existingPlan.id, userId: uid });
      } else {
        toInsert.push(uid);
      }
    }

    await db.transaction(async (tx) => {
      if (toInsert.length > 0) {
        await tx.insert(calendarPlans).values(
          toInsert.map((uid) => ({
            userId: uid,
            teamId: d.teamId,
            planDate: d.planDate,
            note: d.note || null,
            allocationId: d.allocationId ?? null,
            createdById: currentUser.id,
          }))
        );
      }

      for (const item of toUpdateIds) {
        await tx
          .update(calendarPlans)
          .set({
            teamId: d.teamId,
            note: d.note || null,
            allocationId: d.allocationId ?? null,
            createdById: currentUser.id,
            updatedAt: new Date(),
          })
          .where(eq(calendarPlans.id, item.planId));
      }
    });

    const savedCount = toInsert.length + toUpdateIds.length;
    if (savedCount === 0 && (skippedWithLhp.length > 0 || skippedWithOtherPlan.length > 0)) {
      return NextResponse.json(
        {
          error:
            skippedWithLhp.length > 0
              ? `Pegawai terpilih sudah memiliki LHP pada tanggal ini (${skippedWithLhp.map((x) => `${x.name}: ${x.teamCode}`).join(", ")}).`
              : `Pegawai terpilih sudah memiliki tanda rencana kegiatan lain (${skippedWithOtherPlan.map((x) => `${x.name}: ${x.teamCode}`).join(", ")}).`,
          skippedWithLhp,
          skippedWithOtherPlan,
        },
        { status: 409 }
      );
    }

    return NextResponse.json(
      {
        savedCount,
        skippedWithLhp,
        skippedWithOtherPlan,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create calendar plan error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan penanda tanggal" },
      { status: 500 }
    );
  }
}
