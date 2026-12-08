import { NextResponse } from "next/server";
import { eq } from "drizzle-orm";
import { db } from "@/db";
import { users } from "@/db/schema";
import { getCurrentUser } from "@/lib/auth";
import { validateImageMagicBytes } from "@/lib/security";
import { deleteMediaFile, uploadMediaFile } from "@/lib/storage";

export async function POST(req: Request) {
  const currentUser = await getCurrentUser();
  if (!currentUser) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json(
        { error: "File tanda tangan wajib diunggah" },
        { status: 400 }
      );
    }

    if (file.size > 2 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Ukuran gambar tanda tangan maksimal 2MB" },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const verifiedImage = validateImageMagicBytes(buffer);
    if (!verifiedImage.ok) {
      return NextResponse.json({ error: verifiedImage.error }, { status: 400 });
    }

    const uploaded = await uploadMediaFile(
      buffer,
      "signatures",
      verifiedImage.contentType,
      verifiedImage.ext
    );

    const [existing] = await db
      .select({ signaturePath: users.signaturePath })
      .from(users)
      .where(eq(users.id, currentUser.id))
      .limit(1);

    await db
      .update(users)
      .set({
        signatureUrl: uploaded.url,
        signaturePath: uploaded.storagePath,
        updatedAt: new Date(),
      })
      .where(eq(users.id, currentUser.id));

    if (existing?.signaturePath) {
      await deleteMediaFile(existing.signaturePath);
    }

    return NextResponse.json({ signatureUrl: uploaded.url });
  } catch (err) {
    console.error("Upload signature error:", err);
    return NextResponse.json(
      { error: "Gagal mengunggah tanda tangan" },
      { status: 500 }
    );
  }
}
