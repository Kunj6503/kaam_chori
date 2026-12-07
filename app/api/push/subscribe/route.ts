// POST /api/push/subscribe  body: { subscription: { endpoint, keys: { p256dh, auth } } }
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const sub = body?.subscription;
  if (!sub?.endpoint || !sub?.keys?.p256dh || !sub?.keys?.auth) {
    return Response.json({ error: "Invalid subscription" }, { status: 400 });
  }

  await sql`
    INSERT INTO push_subscriptions (member_id, endpoint, p256dh, auth)
    VALUES (${me.id}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
    ON CONFLICT (endpoint) DO UPDATE
      SET member_id = EXCLUDED.member_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`;
  return Response.json({ ok: true });
}
