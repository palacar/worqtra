import { NextResponse, type NextRequest } from "next/server";
import { readSession, SESSION_COOKIE } from "@/lib/jwt";
import { technicianForbiddenPath } from "@/lib/permissions";

const PUBLIC_PATH = [/^\/login$/, /^\/signup(?:\/complete)?$/, /^\/forgot-password$/, /^\/reset-password$/, /^\/p\//, /^\/portal(?:\/.*)?$/, /^\/api\/p\//, /^\/api\/portal\//, /^\/api\/documents\/images\//, /^\/api\/promo$/, /^\/api\/signup$/, /^\/api\/auth\//, /^\/api\/stripe\/webhook$/, /^\/api\/webhooks\/stripe-connect$/, /^\/api\/health$/, /^\/icon(?:\.svg)?$/, /^\/manifest\.webmanifest$/, /^\/portal\/manifest$/, /^\/p\/manifest$/, /^\/sw\.js$/, /^\/api\/cron\/reminders$/];

export async function middleware(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATH.some((pattern) => pattern.test(pathname));
  const token = request.cookies.get(SESSION_COOKIE)?.value;
  const session = token ? await readSession(token) : null;

  if (!session && !isPublic) {
    if (pathname.startsWith("/api/")) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }
    const login = new URL("/login", request.url);
    login.searchParams.set("next", pathname);
    const response = NextResponse.redirect(login);
    if (token) response.cookies.delete(SESSION_COOKIE);
    return response;
  }

  const role = session?.role;
  if (role === "TECHNICIAN" && technicianForbiddenPath(pathname)) {
    if (pathname.startsWith("/api/")) return NextResponse.json({ error: "Forbidden" }, { status: 403 });
    return new NextResponse("Forbidden", { status: 403 });
  }
  if (role === "MANAGER" && (pathname.startsWith("/team") || pathname.startsWith("/settings/team"))) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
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
    return NextResponse.redirect(new URL("/master", request.url));
  }
  if (role && role !== "MASTER" && pathname.startsWith("/master")) {
    return NextResponse.redirect(new URL("/dashboard", request.url));
  }

  const requestHeaders = new Headers(request.headers);
  requestHeaders.set("x-pathname", pathname);
  return NextResponse.next({ request: { headers: requestHeaders } });
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|manifest.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp|ico)$).*)"],
};
