import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { validateLhpDateForUser } from "@/lib/calendar-rules";
import { isValidUuid } from "@/lib/security";

export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const rawTeamId = searchParams.get("teamId") || undefined;
  const rawExcludeLhpId = searchParams.get("excludeLhpId") || undefined;

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "Parameter date (YYYY-MM-DD) wajib diisi" },
      { status: 400 }
    );
  }

  if (rawTeamId && !isValidUuid(rawTeamId)) {
    return NextResponse.json({ error: "ID tim tidak valid" }, { status: 400 });
  }

  if (rawExcludeLhpId && !isValidUuid(rawExcludeLhpId)) {
    return NextResponse.json({ error: "ID LHP tidak valid" }, { status: 400 });
  }

  try {
    const result = await validateLhpDateForUser({
      userId: currentUser.id,
      taskDate: date,
      teamId: rawTeamId,
      excludeLhpId: rawExcludeLhpId,
    });

    return NextResponse.json(result);
  } catch (err) {
    console.error("Calendar check error:", err);
    return NextResponse.json(
      { error: "Gagal memeriksa validasi tanggal" },
      { status: 500 }
    );
  }
}
