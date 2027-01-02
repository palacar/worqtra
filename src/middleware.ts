import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/lib/jwt";
import { technicianForbiddenPath } from "@/lib/permissions";

const PUBLIC_PATH = [/^\/login$/, /^\/signup(?:\/complete)?$/, /^\/forgot-password$/, /^\/reset-password$/, /^\/terms$/, /^\/privacy$/, /^\/data-processing$/, /^\/legal\/accept$/, /^\/p\//, /^\/portal(?:\/.*)?$/, /^\/api\/p\//, /^\/api\/portal\//, /^\/api\/documents\/images\//, /^\/api\/promo$/, /^\/api\/signup$/, /^\/api\/auth\//, /^\/api\/errors$/, /^\/api\/stripe\/webhook$/, /^\/api\/webhooks\/stripe-connect$/, /^\/api\/health$/, /^\/icon(?:\.svg)?$/, /^\/manifest\.webmanifest$/, /^\/portal\/manifest$/, /^\/p\/manifest$/, /^\/sw\.js$/, /^\/api\/cron\/reminders$/];

function withSecurityHeaders(response: NextResponse, pathname: string) {
  const embeddable = pathname.startsWith("/p/forms");
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set("Permissions-Policy", "geolocation=(self), camera=(self), microphone=()");
  const pdfPreview = /\/pdf$/.test(pathname);
  response.headers.set("X-Frame-Options", embeddable || pdfPreview ? "SAMEORIGIN" : "DENY");
  if (process.env.NODE_ENV === "production") response.headers.set("Strict-Transport-Security", "max-age=63072000; includeSubDomains");
  response.headers.set(
    "Content-Security-Policy",
    [
      "default-src 'self'",
      "script-src 'self' 'unsafe-inline' 'unsafe-eval'",
      "style-src 'self' 'unsafe-inline'",
      "img-src 'self' data: blob: https://*.tile.openstreetmap.org https://tile.openstreetmap.org",
      "connect-src 'self'",
      "font-src 'self' data:",
      "worker-src 'self' blob:",
      "frame-src 'self' blob:",
      "object-src 'self' blob:",
      embeddable ? "frame-ancestors *" : pdfPreview ? "frame-ancestors 'self'" : "frame-ancestors 'none'",
    ].join("; "),
  );
  return response;
}

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATH.some((pattern) => pattern.test(pathname));
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await readSession(token) : null;

  if (!session && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return withSecurityHeaders(NextResponse.json({ error: "Unauthorized" }, { status: 401 }), pathname);
    }
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    const response = NextResponse.redirect(login);
    if (token) response.cookies.delete(SESSION_COOKIE);
    return withSecurityHeaders(response, pathname);
  }

  const role = session?.role;
  if (role === "TECHNICIAN" && technicianForbiddenPath(pathname)) {
    if (pathname.startsWith("/api/")) return withSecurityHeaders(NextResponse.json({ error: "Forbidden" }, { status: 403 }), pathname);
    return withSecurityHeaders(new NextResponse("Forbidden", { status: 403 }), pathname);
  }
  if (role === "MANAGER" && (pathname.startsWith("/team") || pathname.startsWith("/settings/team"))) {
    return withSecurityHeaders(NextResponse.redirect(new URL("/dashboard", request.url)), pathname);
  }
  const supportCompanyId = request.cookies.get("supportCompanyId")?.value;
  if (
    role === "MASTER" &&
    !supportCompanyId &&
    !pathname.startsWith("/master") &&
    pathname !== "/account" &&
    !pathname.startsWith("/api") &&
    !isPublic
  ) {
    return withSecurityHeaders(NextResponse.redirect(new URL("/master", request.url)), pathname);
  }
  if (role && role !== "MASTER" && pathname.startsWith("/master")) {
    return withSecurityHeaders(NextResponse.redirect(new URL("/dashboard", request.url)), pathname);
  }

  const method = request.method.toUpperCase();
  const site = request.headers.get("sec-fetch-site");
  const csrfExempt = pathname.startsWith("/api/stripe/") || pathname.startsWith("/api/webhooks/") || pathname.startsWith("/api/cron/");
  if (!csrfExempt && method !== "GET" && method !== "HEAD" && method !== "OPTIONS" && site && site !== "same-origin" && site !== "none") {
    return withSecurityHeaders(NextResponse.json({ error: "Forbidden" }, { status: 403 }), pathname);
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  return withSecurityHeaders(NextResponse.next({ request: { headers: requestHeaders } }), pathname);
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
