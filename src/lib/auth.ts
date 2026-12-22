import { cache } from "react";
import { cookies } from "next/headers";
import {
  SESSION_COOKIE_NAME,
  createSessionToken,
  verifySessionToken,
  type SessionPayload,
} from "@/lib/session";
import { getUserFromSessionToken, type CurrentUser } from "@/lib/auth-user";

export { SESSION_COOKIE_NAME, createSessionToken, verifySessionToken };
export type { SessionPayload, CurrentUser };

export async function setSessionCookie(payload: SessionPayload) {
  const token = await createSessionToken(payload);
  const cookieStore = await cookies();
  cookieStore.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 60 * 60 * 24 * 7,
  });
}

export async function clearSessionCookie() {
  const cookieStore = await cookies();
  cookieStore.delete(SESSION_COOKIE_NAME);
}

/**
 * Deduplikasi per-request via React.cache():
 * Jika layout + nested layout + server page sama-sama memanggil getCurrentUser(),
 * database hanya dipanggil 1 kali saja per request!
 */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  return getUserFromSessionToken(token);
});
