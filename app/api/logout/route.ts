// POST /api/logout  body: { endpoint? } → log out on this phone.
// `endpoint` is this phone's reminders address (if reminders are on): it's removed too,
// so the next person using this phone doesn't get the previous person's reminders.
import { sql } from "@/lib/db";
import { clearSession, getSessionMember } from "@/lib/session";

export async function POST(request: Request) {
  const me = await getSessionMember();
  const body = await request.json().catch(() => null);
  const endpoint = typeof body?.endpoint === "string" ? body.endpoint : "";
  if (me && endpoint) {
    await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND member_id = ${me.id}`;
  }
  await clearSession();
  return Response.json({ ok: true });
}
