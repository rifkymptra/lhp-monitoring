import { NextResponse } from "next/server";
import { getCurrentUser } from "@/lib/auth";
import { loadAuthorizedBatchLhps } from "@/lib/batch-lhp";
import { generateBatchLhpDocxBuffer } from "@/lib/lhp-docx";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/lhps/batch-docx
 * Body: { lhpIds: string[], label?: string }
 */
export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const body = await req.json();
    const loaded = await loadAuthorizedBatchLhps(body, currentUser);
    if (!loaded.ok) {
      return NextResponse.json(
        { error: loaded.error },
        { status: loaded.status }
      );
    }

    const buffer = await generateBatchLhpDocxBuffer(loaded.items);
    const safeName = `${loaded.suggestedBaseName}.docx`;

    return new NextResponse(new Uint8Array(buffer), {
      status: 200,
      headers: {
        "Content-Type":
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Cache-Control": "no-store",
      },
    });
  } catch (err) {
    console.error("Batch DOCX export error:", err);
    return NextResponse.json(
      { error: "Gagal menggabungkan dokumen Word. Silakan coba lagi." },
      { status: 500 }
    );
  }
}
