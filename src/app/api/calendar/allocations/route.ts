import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import {
  teamAllocations,
  teamAllocationUsers,
  teams,
} from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";

const createAllocationSchema = z
  .object({
    teamId: z.string().uuid("Pilih tim/kegiatan terlebih dahulu"),
    title: z
      .string()
      .trim()
      .min(2, "Judul alokasi wajib diisi (min. 2 karakter)")
      .max(180),
    startDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai tidak valid"),
    endDate: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal selesai tidak valid"),
    targetCount: z
      .number()
      .int()
      .min(1, "Target minimal 1 LHP")
      .max(31, "Target maksimal 31 LHP")
      .default(1),
    note: z.string().trim().max(500).optional().nullable(),
    applyToAllMembers: z.boolean().default(true),
    userIds: z.array(z.string().uuid()).optional().default([]),
    repeatMonths: z.number().int().min(1).max(12).optional().default(1),
  })
  .refine((d) => d.endDate >= d.startDate, {
    message: "Tanggal selesai tidak boleh lebih awal dari tanggal mulai",
    path: ["endDate"],
  })
  .refine((d) => d.applyToAllMembers || d.userIds.length > 0, {
    message: "Pilih minimal 1 pegawai bila tidak berlaku untuk semua anggota tim",
    path: ["userIds"],
  });

function shiftDateByMonths(dateStr: string, offsetMonths: number): string {
  if (offsetMonths === 0) return dateStr;
  const [y, m, d] = dateStr.split("-").map(Number);
  const totalMonths = y * 12 + (m - 1) + offsetMonths;
  const targetYear = Math.floor(totalMonths / 12);
  const targetMonth = (totalMonths % 12) + 1;
  const maxDayInMonth = new Date(targetYear, targetMonth, 0).getDate();
  const clampedDay = Math.min(d, maxDayInMonth);
  return `${targetYear}-${String(targetMonth).padStart(2, "0")}-${String(clampedDay).padStart(2, "0")}`;
}

/**
 * POST /api/calendar/allocations
 * Khusus Admin atau Ketua Tim terkait:
 * Membuat alokasi rentang kegiatan (mis. KSA 24-30 Jan target 1 LHP, atau kegiatan lain dengan target 1, 2, 3+ LHP).
 * Mendukung salin otomatis ke beberapa bulan berikutnya (repeatMonths: 1..12).
 */
export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const parsed = createAllocationSchema.safeParse({
      ...body,
      targetCount: Number(body?.targetCount ?? 1),
      repeatMonths: Number(body?.repeatMonths ?? 1),
    });

    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const d = parsed.data;
    const canManageTeam =
      currentUser.role === "ADMIN" ||
      currentUser.ledTeamIds.includes(d.teamId);

    if (!canManageTeam) {
      return NextResponse.json(
        {
          error:
            "Hanya Admin atau Ketua Tim terkait yang dapat membuat alokasi kegiatan",
        },
        { status: 403 }
      );
    }

    const [team] = await db
      .select({ id: teams.id, isActive: teams.isActive })
      .from(teams)
      .where(eq(teams.id, d.teamId))
      .limit(1);

    if (!team || !team.isActive) {
      return NextResponse.json(
        { error: "Tim/kegiatan tidak ditemukan atau tidak aktif" },
        { status: 400 }
      );
    }

    const uniqueUserIds = Array.from(new Set(d.userIds));
    const createdRows = await db.transaction(async (tx) => {
      const results = [];
      for (let i = 0; i < d.repeatMonths; i++) {
        const startDate = shiftDateByMonths(d.startDate, i);
        const endDate = shiftDateByMonths(d.endDate, i);
        const [alloc] = await tx
          .insert(teamAllocations)
          .values({
            teamId: d.teamId,
            title: d.title,
            startDate,
            endDate: endDate >= startDate ? endDate : startDate,
            targetCount: d.targetCount,
            note: d.note || null,
            applyToAllMembers: d.applyToAllMembers,
            createdById: currentUser.id,
          })
          .returning();

        if (!d.applyToAllMembers && uniqueUserIds.length > 0) {
          await tx.insert(teamAllocationUsers).values(
            uniqueUserIds.map((uid) => ({
              allocationId: alloc.id,
              userId: uid,
            }))
          );
        }
        results.push(alloc);
      }
      return results;
    });

    return NextResponse.json(
      {
        allocations: createdRows,
        createdCount: createdRows.length,
      },
      { status: 201 }
    );
  } catch (err) {
    console.error("Create team allocation error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan alokasi kegiatan" },
      { status: 500 }
    );
  }
}
