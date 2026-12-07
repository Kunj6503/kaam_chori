// POST /api/me/account  body: { email, password } → first-time setup of your own sign-in, from inside the app.
// Only while you're signed in and have no password yet (e.g. the admin, who was signed in before email login existed).
// Afterwards use Change password (Settings) or Forgot password (sign-in screen).
import { sql } from "@/lib/db";
import { getSessionMember, setSession } from "@/lib/session";
import { hashPassword, isValidEmail, normalizeEmail, passwordProblem } from "@/lib/password";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");
  if (!isValidEmail(email)) return Response.json({ error: "Enter a valid email" }, { status: 400 });
  const problem = passwordProblem(password);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  const taken = await sql`SELECT 1 FROM members WHERE email = ${email} AND id <> ${me.id}`;
  if (taken.length > 0) return Response.json({ error: "That email is already used by another housemate" }, { status: 409 });

  const updated = await sql`
    UPDATE members SET email = ${email}, password_hash = ${hashPassword(password)}, session_version = session_version + 1
    WHERE id = ${me.id} AND password_hash IS NULL
    RETURNING session_version`;
  if (updated.length === 0) {
    return Response.json({ error: "You already have a password. Use Change password instead." }, { status: 409 });
  }
  // Old invite links for this account stop working
  await sql`UPDATE auth_tokens SET used_at = now() WHERE member_id = ${me.id} AND used_at IS NULL`;
  await setSession(me.id, updated[0].session_version); // stay signed in here, signed out elsewhere
  return Response.json({ ok: true });
}
