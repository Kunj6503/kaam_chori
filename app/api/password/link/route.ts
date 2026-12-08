// GET  /api/password/link?token=… → is this invite/reset link still good? { kind, name, email }
// POST /api/password/link  body: { token, password } → set the password, use up the link, log in
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { setSession } from "@/lib/session";
import { hashPassword, passwordProblem } from "@/lib/password";
import { findToken, spendToken } from "@/lib/tokens";

const EXPIRED = "This link has expired or was already used. Ask for a new one with \"Forgot password?\".";

export async function GET(request: Request) {
  await connection();
  const token = new URL(request.url).searchParams.get("token") ?? "";
  const info = await findToken(token);
  if (!info) return Response.json({ error: EXPIRED }, { status: 410 });
  return Response.json({ kind: info.kind, name: info.name, email: info.email });
}

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const password = String(body?.password ?? "");
  const problem = passwordProblem(password);
  if (problem) return Response.json({ error: problem }, { status: 400 });

  const info = await findToken(String(body?.token ?? ""));
  if (!info || !(await spendToken(info.id))) return Response.json({ error: EXPIRED }, { status: 410 });

  // New password logs this person out everywhere else, then logs them in here
  const updated = await sql`
    UPDATE members SET password_hash = ${hashPassword(password)}, session_version = session_version + 1,
      failed_logins = 0, locked_until = NULL
    WHERE id = ${info.member_id} AND active
    RETURNING id, name, is_admin, session_version`;
  if (updated.length === 0) return Response.json({ error: EXPIRED }, { status: 410 });
  // Any other open links for this person stop working too
  await sql`UPDATE auth_tokens SET used_at = now() WHERE member_id = ${info.member_id} AND used_at IS NULL`;
  // Every other phone is signed out, so it stops getting this person's reminders.
  // (A phone that should keep them signs up again when Settings is opened there.)
  await sql`DELETE FROM push_subscriptions WHERE member_id = ${info.member_id}`;

  await setSession(updated[0].id, updated[0].session_version);
  return Response.json({ member: { id: updated[0].id, name: updated[0].name, is_admin: updated[0].is_admin } });
}
