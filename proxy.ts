// Startup gate (specs/motion.md, Task 1): runs on the server before a page is rendered.
// Someone with no valid login cookie who opens an in-app page goes straight to /login,
// so the home screen (or Settings, Board...) never flashes up first.
// This only checks the cookie's signature (fast, no database). The API routes still check
// the database on every request, so this is about a clean start, not security.
import { NextResponse, type NextRequest } from "next/server";
import { COOKIE_NAME, readSignedCookie } from "@/lib/session-cookie";

export function proxy(request: NextRequest) {
  if (readSignedCookie(request.cookies.get(COOKIE_NAME)?.value)) return NextResponse.next();
  return NextResponse.redirect(new URL("/login", request.url));
}

// Only the pages that need a login. /login, /forgot, /set-password, the API and files are left alone.
export const config = {
  matcher: ["/", "/activity", "/admin", "/board", "/settings"],
};
