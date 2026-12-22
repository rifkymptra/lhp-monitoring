import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { SESSION_COOKIE_NAME, verifySessionToken } from "@/lib/session";

const PUBLIC_PATHS = ["/login", "/api/auth/login", "/manifest.json"];
const MUTATING_METHODS = new Set(["POST", "PATCH", "PUT", "DELETE"]);

function isSameOriginMutation(request: NextRequest): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true; // Non-browser / same-origin requests without Origin header
  const host =
    request.headers.get("x-forwarded-host") || request.headers.get("host");
  if (!host) return true;
  try {
    const originHost = new URL(origin).host.toLowerCase();
    return originHost === host.toLowerCase();
  } catch {
    return false;
  }
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (
    pathname.startsWith("/_next") ||
    pathname.startsWith("/assets") ||
    pathname.startsWith("/icons") ||
    pathname === "/sw.js" ||
    pathname === "/offline.html" ||
    (!pathname.startsWith("/api/") &&
      !pathname.startsWith("/uploads") &&
      /\.(svg|webp|png|jpe?g|gif|ico|json)$/i.test(pathname))
  ) {
    return NextResponse.next();
  }

  // Defense-in-depth CSRF: pastikan request mutasi API berasal dari origin yang sama
  if (pathname.startsWith("/api/") && MUTATING_METHODS.has(request.method)) {
    if (!isSameOriginMutation(request)) {
      return NextResponse.json(
        { error: "Permintaan lintas-origin tidak diizinkan" },
        { status: 403 }
      );
    }
  }

  const isPublic = PUBLIC_PATHS.some((p) => pathname.startsWith(p));
  if (isPublic) {
    // Jangan redirect /login -> /dashboard di middleware (Edge tidak cek tokenVersion/isActive di DB
    // sehingga bisa memicu ERR_TOO_MANY_REDIRECTS). Pengecekan redirect dilakukan di Server Page /login.
    return NextResponse.next();
  }

  const token = request.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    return NextResponse.redirect(new URL("/login", request.url));
  }

  const session = await verifySessionToken(token);
  if (!session) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Sesi tidak valid" }, { status: 401 });
    }
    const res = NextResponse.redirect(new URL("/login", request.url));
    res.cookies.delete(SESSION_COOKIE_NAME);
    return res;
  }

  if (pathname.startsWith("/admin") && session.role !== "ADMIN") {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  return NextResponse.next();
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
