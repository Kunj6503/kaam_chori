// POST /api/push/unsubscribe  body: { endpoint } → turn reminders off on this phone
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const endpoint = String(body?.endpoint ?? "");
  if (!endpoint) return Response.json({ error: "Missing endpoint" }, { status: 400 });

  await sql`DELETE FROM push_subscriptions WHERE endpoint = ${endpoint} AND member_id = ${me.id}`;
  return Response.json({ ok: true });
}
