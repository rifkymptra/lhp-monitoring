import { SignJWT, jwtVerify } from "jose";

export const SESSION_COOKIE_NAME = "sipandu_session";

export interface SessionPayload {
  userId: string;
  username: string;
  role: "ADMIN" | "PIMPINAN" | "PEGAWAI";
}

function getSecretKey() {
  const secret =
    process.env.AUTH_SECRET ||
    "sipandu-dev-fallback-secret-change-in-production-2026";
  return new TextEncoder().encode(secret);
}

export async function createSessionToken(payload: SessionPayload) {
  return new SignJWT({ ...payload })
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
      };
    }
    return null;
  } catch {
    return null;
  }
}
