import { type NextRequest, NextResponse } from "next/server";
import { PLAYER_TOKEN_COOKIE } from "@/lib/player-cookies";
import { LINK_SEARCH_HEADER } from "@/lib/player-link";

const CUID_PATTERN = /^c[a-z0-9]{24,}$/;

const INTERNAL_PATHS = new Set(["/connect", "/manifest.json", "/sw.js"]);

export function middleware(request: NextRequest): NextResponse {
  const { pathname } = request.nextUrl;

  if (INTERNAL_PATHS.has(pathname)) {
    return NextResponse.next();
  }

  // API routes are not player-token pages (cookie auth happens in the route).
  if (pathname.startsWith("/api/")) {
    return NextResponse.next();
  }

  const token = pathname.split("/")[1];

  if (token && !CUID_PATTERN.test(token)) {
    return NextResponse.rewrite(new URL("/not-found", request.url));
  }

  // Persist token for same-origin subresources (e.g. cromo `<img>`) before hydration.
  if (token && CUID_PATTERN.test(token)) {
    const headers = new Headers(request.headers);
    headers.set(LINK_SEARCH_HEADER, request.nextUrl.search);
    const response = NextResponse.next({ request: { headers } });
    response.cookies.set(PLAYER_TOKEN_COOKIE, token, {
      path: "/",
      maxAge: 60 * 60 * 24 * 365,
      sameSite: "lax",
      secure: request.nextUrl.protocol === "https:",
    });
    return response;
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    "/((?!_next|[^?]*\\.(?:html?|css|js(?!on)|jpe?g|webp|png|gif|svg|ttf|woff2?|ico|csv|docx?|xlsx?|zip|webmanifest)).*)",
  ],
};
