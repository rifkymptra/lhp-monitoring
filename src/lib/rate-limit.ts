import { inArray } from "drizzle-orm";
import { db } from "@/db";
import { loginAttempts } from "@/db/schema";

const WINDOW_MS = 15 * 60 * 1000; // 15 menit
const MAX_ATTEMPTS_USER_IP = 8; // 8 gagal per kombinasi IP+username -> kunci 15 menit
const MAX_ATTEMPTS_IP = 25; // 25 gagal per IP (mencegah password spraying)

export interface RateLimitCheckResult {
  allowed: boolean;
  retryAfterSeconds?: number;
}

function buildKeys(ip: string | null, username: string) {
  const cleanIp = (ip || "unknown").slice(0, 64);
  const cleanUser = username.toLowerCase().slice(0, 64);
  return {
    userIpKey: `u:${cleanIp}:${cleanUser}`,
    ipKey: `ip:${cleanIp}`,
  };
}

/**
 * Cek apakah IP atau pasangan IP+username sedang dikunci sementara akibat terlalu banyak gagal login.
 * Fail-open: jika tabel sementara tidak terjangkau, jangan memblokir login normal.
 */
export async function checkLoginRateLimit(
  ip: string | null,
  username: string
): Promise<RateLimitCheckResult> {
  try {
    const { userIpKey, ipKey } = buildKeys(ip, username);
    const now = Date.now();
    const rows = await db
      .select()
      .from(loginAttempts)
      .where(inArray(loginAttempts.key, [userIpKey, ipKey]));

    let maxRetrySec = 0;
    for (const row of rows) {
      if (row.lockedUntil && row.lockedUntil.getTime() > now) {
        const sec = Math.ceil((row.lockedUntil.getTime() - now) / 1000);
        if (sec > maxRetrySec) maxRetrySec = sec;
      }
    }

    if (maxRetrySec > 0) {
      return { allowed: false, retryAfterSeconds: maxRetrySec };
    }
    return { allowed: true };
  } catch (err) {
    console.warn("Rate limit check skipped:", err);
    return { allowed: true };
  }
}

async function incrementBucket(key: string, maxAttempts: number, now: Date) {
  const rows = await db
    .select()
    .from(loginAttempts)
    .where(inArray(loginAttempts.key, [key]))
    .limit(1);

  const existing = rows[0];
  const nowMs = now.getTime();
  const windowExpired =
    !existing || nowMs - existing.windowStart.getTime() > WINDOW_MS;

  const nextAttempts = windowExpired ? 1 : existing.attempts + 1;
  const nextWindowStart = windowExpired ? now : existing.windowStart;
  const nextLockedUntil =
    nextAttempts >= maxAttempts ? new Date(nowMs + WINDOW_MS) : null;

  await db
    .insert(loginAttempts)
    .values({
      key,
      attempts: nextAttempts,
      windowStart: nextWindowStart,
      lockedUntil: nextLockedUntil,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: loginAttempts.key,
      set: {
        attempts: nextAttempts,
        windowStart: nextWindowStart,
        lockedUntil: nextLockedUntil,
        updatedAt: now,
      },
    });
}

export async function recordLoginFailure(
  ip: string | null,
  username: string
): Promise<void> {
  try {
    const { userIpKey, ipKey } = buildKeys(ip, username);
    const now = new Date();
    await Promise.all([
      incrementBucket(userIpKey, MAX_ATTEMPTS_USER_IP, now),
      incrementBucket(ipKey, MAX_ATTEMPTS_IP, now),
    ]);
  } catch (err) {
    console.warn("Rate limit failure record skipped:", err);
  }
}

export async function clearLoginFailures(
  ip: string | null,
  username: string
): Promise<void> {
  try {
    const { userIpKey } = buildKeys(ip, username);
    await db
      .delete(loginAttempts)
      .where(inArray(loginAttempts.key, [userIpKey]));
  } catch (err) {
    console.warn("Rate limit clear skipped:", err);
  }
}
