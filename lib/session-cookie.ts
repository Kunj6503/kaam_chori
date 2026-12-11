// The login cookie's format and signature, with no database and no Next.js imports,
// so both lib/session.ts and proxy.ts (which runs before any page) can use it.
// Cookie value: "memberId:sessionVersion.signature".
import { createHmac, timingSafeEqual } from "node:crypto";

export const COOKIE_NAME = "house_member";

export function sign(value: string): string {
  const secret = process.env.SESSION_SECRET;
  if (!secret) throw new Error("SESSION_SECRET is missing. Add it to .env.local");
  return createHmac("sha256", secret).update(value).digest("hex");
}

// The member id and session version, or null if the cookie is missing, malformed or tampered with.
// Only proves the server made this cookie; whether that person is still active is a database question.
export function readSignedCookie(raw: string | undefined): { id: number; version: number } | null {
  if (!raw) return null;
  const [value, signature] = raw.split(".");
  if (!value || !signature) return null;
  const expected = sign(value);
  if (signature.length !== expected.length || !timingSafeEqual(Buffer.from(signature), Buffer.from(expected))) {
    return null;
  }
  const [id, version] = value.split(":").map(Number);
  if (!Number.isInteger(id) || !Number.isInteger(version)) return null;
  return { id, version };
}
