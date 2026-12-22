import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { calendarBlocks } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { isValidUuid } from "@/lib/security";

export async function DELETE(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  const { id } = await context.params;
  if (!isValidUuid(id)) {
    return NextResponse.json({ error: "ID penanda tidak valid" }, { status: 400 });
  }
  try {
    await db.delete(calendarBlocks).where(eq(calendarBlocks.id, id));

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "BLOCK_DELETE",
      targetType: "calendar_block",
      targetId: id,
      req,
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("Delete block error:", err);
    return NextResponse.json(
      { error: "Gagal menghapus penanda tanggal" },
      { status: 500 }
    );
  }
}
