import { NextResponse } from "next/server";
import { z } from "zod";
import { db } from "@/db";
import { appSettings } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { recordAuditLog } from "@/lib/audit";
import { getOfficeHeadSettings } from "@/lib/settings";

const updateSettingsSchema = z.object({
  headOfficeTitle: z.string().trim().min(2).max(150),
  headOfficeName: z.string().trim().min(2).max(150),
  headOfficeNip: z.string().trim().min(2).max(60),
});

export async function GET() {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  const settings = await getOfficeHeadSettings();
  return NextResponse.json({ settings });
}

export async function PATCH(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser || currentUser.role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 });
  }

  try {
    const body = await req.json();
    const parsed = updateSettingsSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const pairs: Array<[string, string]> = [
      ["head_office_title", parsed.data.headOfficeTitle],
      ["head_office_name", parsed.data.headOfficeName],
      ["head_office_nip", parsed.data.headOfficeNip],
    ];

    for (const [key, value] of pairs) {
      await db
        .insert(appSettings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: appSettings.key,
          set: { value, updatedAt: new Date() },
        });
    }

    await recordAuditLog({
      actorId: currentUser.id,
      actorUsername: currentUser.username,
      action: "SETTINGS_UPDATE",
      targetType: "app_settings",
      details: {
        headOfficeTitle: parsed.data.headOfficeTitle,
        headOfficeName: parsed.data.headOfficeName,
      },
      req,
    });

    return NextResponse.json({ ok: true, settings: parsed.data });
  } catch (err) {
    console.error("Update settings error:", err);
    return NextResponse.json(
      { error: "Gagal menyimpan pengaturan" },
      { status: 500 }
    );
  }
}
