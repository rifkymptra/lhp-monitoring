import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { db } from "@/db";
import { users } from "@/db/schema";
import { setSessionCookie } from "@/lib/auth";
import { getClientIp } from "@/lib/security";
import {
  checkLoginRateLimit,
  clearLoginFailures,
  recordLoginFailure,
} from "@/lib/rate-limit";

// Dummy bcrypt hash (cost 10) untuk mencegah timing side-channel enumerasi username
const DUMMY_BCRYPT_HASH =
  "$2a$10$CwTycUXWue0Thq9StjUM0uJ8hN/yL5pZ4Q7o3E8tM0b3K4G1tV2W.";

const loginSchema = z.object({
  username: z.string().trim().min(1, "Username wajib diisi"),
  password: z.string().min(1, "Password wajib diisi"),
});

export async function POST(req: Request) {
  try {
    const body = await req.json();
    const parsed = loginSchema.safeParse(body);
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Input tidak valid" },
        { status: 400 }
      );
    }

    const username = parsed.data.username.toLowerCase();
    const clientIp = getClientIp(req);

    // Rate limit brute-force per IP & per kombinasi IP+username
    const limitCheck = await checkLoginRateLimit(clientIp, username);
    if (!limitCheck.allowed) {
      const waitMin = Math.max(1, Math.ceil((limitCheck.retryAfterSeconds || 60) / 60));
      return NextResponse.json(
        {
          error: `Terlalu banyak percobaan login gagal. Coba lagi dalam ${waitMin} menit.`,
        },
        {
          status: 429,
          headers: {
            "Retry-After": String(limitCheck.retryAfterSeconds || 60),
          },
        }
      );
    }

    const [user] = await db
      .select({
        id: users.id,
        username: users.username,
        name: users.name,
        role: users.role,
        passwordHash: users.passwordHash,
        isActive: users.isActive,
        tokenVersion: users.tokenVersion,
      })
      .from(users)
      .where(eq(users.username, username))
      .limit(1);

    const hashToCompare = user?.isActive ? user.passwordHash : DUMMY_BCRYPT_HASH;
    const passwordMatches = await bcrypt.compare(
      parsed.data.password,
      hashToCompare
    );

    if (!user || !user.isActive || !passwordMatches) {
      await recordLoginFailure(clientIp, username);
      return NextResponse.json(
        { error: "Username atau password salah" },
        { status: 401 }
      );
    }

    await Promise.all([
      clearLoginFailures(clientIp, username),
      setSessionCookie({
        userId: user.id,
        username: user.username,
        role: user.role,
        tokenVersion: user.tokenVersion,
      }),
    ]);

    return NextResponse.json({
      user: {
        id: user.id,
        username: user.username,
        name: user.name,
        role: user.role,
      },
    });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Terjadi kesalahan pada server" },
      { status: 500 }
    );
  }
}
