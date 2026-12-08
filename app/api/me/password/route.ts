// POST /api/me/password  body: { currentPassword, newPassword } → change your password (logs out your other phones)
import { sql } from "@/lib/db";
import { getSessionMember, setSession } from "@/lib/session";
import { checkPassword, hashPassword, passwordProblem } from "@/lib/password";
import { reserveAttemptById, LOCKED_MESSAGE } from "@/lib/lockout";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const currentPassword = String(body?.currentPassword ?? "");
  const newPassword = String(body?.newPassword ?? "");
  const problem = passwordProblem(newPassword);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  // Same "5 wrong tries → 15 minutes" limit as the login page, so a phone left signed in
  // can't be used to guess the password (which works on every other phone too)
  if ((await reserveAttemptById(me.id)) === "locked") {
    return Response.json({ error: LOCKED_MESSAGE }, { status: 429 });
  }
  const rows = await sql`SELECT password_hash FROM members WHERE id = ${me.id}`;
  if (!checkPassword(currentPassword, rows[0]?.password_hash ?? null)) {
    return Response.json({ error: "Current password is wrong" }, { status: 401 });
  }

  const updated = await sql`
    UPDATE members SET password_hash = ${hashPassword(newPassword)}, session_version = session_version + 1,
      failed_logins = 0, locked_until = NULL
    WHERE id = ${me.id} RETURNING session_version`;
  // Your other phones are signed out now, so they stop getting your reminders too (this one keeps them)
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  await sql`DELETE FROM push_subscriptions WHERE member_id = ${me.id} AND endpoint <> ${endpoint}`;
  await setSession(me.id, updated[0].session_version); // stay logged in on this phone
  return Response.json({ ok: true });
}
