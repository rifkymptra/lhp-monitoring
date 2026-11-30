import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { validateLhpDateForUser } from "@/lib/calendar-rules";

export async function GET(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const date = searchParams.get("date");
  const teamId = searchParams.get("teamId") || undefined;
  const excludeLhpId = searchParams.get("excludeLhpId") || undefined;

  if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    return NextResponse.json(
      { error: "Parameter date (YYYY-MM-DD) wajib diisi" },
      { status: 400 }
    );
  }

  const result = await validateLhpDateForUser({
    userId: currentUser.id,
    taskDate: date,
    teamId,
    excludeLhpId,
  });

  return NextResponse.json(result);
}
