import type { NextApiRequest, NextApiResponse } from "next";
import { SESSION_COOKIE_NAME } from "@/lib/session";
import { getUserFromSessionToken } from "@/lib/auth-user";
import { loadAuthorizedBatchLhps } from "@/lib/batch-lhp";
import { generateBatchLhpPdfBuffer } from "@/lib/lhp-pdf";

/**
 * Pages Router API Route (runtime Node/React standar — aman untuk @react-pdf/renderer di Vercel)
 * POST /api/lhps/batch-pdf
 * Body: { lhpIds: string[], label?: string }
 */
export default async function handler(
  req: NextApiRequest,
  res: NextApiResponse
) {
  if (req.method !== "POST") {
    res.setHeader("Allow", "POST");
    return res.status(405).json({ error: "Method Not Allowed" });
  }

  const token = req.cookies[SESSION_COOKIE_NAME];
  const currentUser = await getUserFromSessionToken(token);
  if (!currentUser) {
    return res.status(401).json({ error: "Unauthorized" });
  }

  try {
    const loaded = await loadAuthorizedBatchLhps(req.body, currentUser);
    if (!loaded.ok) {
      return res.status(loaded.status).json({ error: loaded.error });
    }

    const buffer = await generateBatchLhpPdfBuffer(
      loaded.items,
      `Rekap Gabungan LHP (${loaded.items.length} LHP)`
    );

    const safeName = `${loaded.suggestedBaseName}.pdf`;
    res.setHeader("Content-Type", "application/pdf");
    res.setHeader("Content-Disposition", `attachment; filename="${safeName}"`);
    res.setHeader("Cache-Control", "no-store");
    return res.status(200).send(buffer);
  } catch (err) {
    console.error("Batch PDF export error:", err);
    return res.status(500).json({
      error: "Gagal menggabungkan dokumen PDF. Silakan coba lagi.",
    });
  }
}
