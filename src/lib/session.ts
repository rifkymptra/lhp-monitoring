import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "sipandu_session";

export interface SessionPayload {
  userId: string;
  username: string;
  role: "ADMIN" | "PIMPINAN" | "PEGAWAI";
  tokenVersion?: number;
}

const DEV_FALLBACK_SECRET =
  "sipandu-dev-fallback-secret-change-in-production-2026";

function getSecretKey() {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (process.env.NODE_ENV === "production") {
    if (!envSecret || envSecret.length < 32) {
      throw new Error(
        "CRITICAL SECURITY ERROR: AUTH_SECRET wajib diatur di production minimal 32 karakter."
      );
    }
    return new TextEncoder().encode(envSecret);
  }

  const secret = envSecret || DEV_FALLBACK_SECRET;
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: SessionPayload) {
  return new SignJWT({
    userId: payload.userId,
    username: payload.username,
    role: payload.role,
    tokenVersion: payload.tokenVersion ?? 1,
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(getSecretKey());
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  try {
    const { payload } = await jwtVerify(token, getSecretKey());
    if (
      typeof payload.userId === "string" &&
      typeof payload.username === "string" &&
      typeof payload.role === "string"
    ) {
      return {
        userId: payload.userId,
        username: payload.username,
        role: payload.role as SessionPayload["role"],
        tokenVersion:
          typeof payload.tokenVersion === "number"
            ? payload.tokenVersion
            : undefined,
      };
    }
    return null;
  } catch {
    return null;
  }
}
