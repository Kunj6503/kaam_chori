// Who is using the app? The cookie holds "memberId:sessionVersion" plus a signature,
// so nobody can edit it to pretend to be someone else. Bumping session_version in the
// database (password change, removal) logs that person out on every phone.
import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";
import { sql } from "./db";

const COOKIE_NAME = "house_member";

export type SessionMember = { id: number; name: string; is_admin: boolean };

function sign(value: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is missing. Add it to .env.local");
  return createHmac("sha256", secret).update(value).digest("hex");
}

// Stay logged in: 400 days is the longest browsers allow, and renewSession() restarts
// the clock every time the app is opened, so in practice you're never logged out.
const COOKIE_OPTIONS = {
  httpOnly: true, // browser JavaScript can't read it
  secure: process.env.NODE_ENV === "production",
  sameSite: "lax" as const,
  path: "/",
  maxAge: 60 * 60 * 24 * 400,
};

export async function setSession(memberId: number, sessionVersion: number) {
  const value = `${memberId}:${sessionVersion}`;
  const cookieStore = await cookies();
  cookieStore.set(COOKIE_NAME, `${value}.${sign(value)}`, COOKIE_OPTIONS);
}

// Re-send the (already checked) cookie with a fresh 400 days. Only in Route Handlers / Server Functions.
export async function renewSession() {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (raw) cookieStore.set(COOKIE_NAME, raw, COOKIE_OPTIONS);
}

export async function clearSession() {
  const cookieStore = await cookies();
  cookieStore.delete(COOKIE_NAME);
}

export async function getSessionMember(): Promise<SessionMember | null> {
  const cookieStore = await cookies();
  const raw = cookieStore.get(COOKIE_NAME)?.value;
  if (!raw) return null;

  const [value, signature] = raw.split(".");
  if (!value || !signature) return null;
  const expected = sign(value);
  if (
    signature.length !== expected.length ||
    !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  ) {
    return null; // cookie was tampered with
  }

  const [id, version] = value.split(":").map(Number);
  const rows = await sql`
    SELECT id, name, is_admin FROM members
    WHERE id = ${id} AND active AND session_version = ${version}`;
  return (rows[0] as SessionMember) ?? null;
}
