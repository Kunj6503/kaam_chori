// POST /api/push/subscribe  body: { subscription: { endpoint, keys: { p256dh, auth } } }
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

// The server later sends pushes to `endpoint`, so only accept a real push service address:
// https, a public host name (not localhost or an IP address), and short text keys.
const KEY = /^[A-Za-z0-9_-]{8,200}={0,2}$/;
function validSubscription(sub: unknown): sub is { endpoint: string; keys: { p256dh: string; auth: string } } {
  const s = sub as { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } } | null;
  if (typeof s?.endpoint !== "string" || s.endpoint.length > 1000) return false;
  if (typeof s.keys?.p256dh !== "string" || typeof s.keys?.auth !== "string") return false;
  if (!KEY.test(s.keys.p256dh) || !KEY.test(s.keys.auth)) return false;
  let url: URL;
  try {
    url = new URL(s.endpoint);
  } catch {
    return false;
  }
  const host = url.hostname;
  const isIp = /^[\d.]+$/.test(host) || host.includes(":") || host.startsWith("[");
  return url.protocol === "https:" && host.includes(".") && !isIp && host !== "localhost" && !host.endsWith(".local");
}

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const sub = body?.subscription;
  if (!validSubscription(sub)) {
    return Response.json({ error: "Invalid subscription" }, { status: 400 });
  }

  await sql`
    INSERT INTO push_subscriptions (member_id, endpoint, p256dh, auth)
    VALUES (${me.id}, ${sub.endpoint}, ${sub.keys.p256dh}, ${sub.keys.auth})
    ON CONFLICT (endpoint) DO UPDATE
      SET member_id = EXCLUDED.member_id, p256dh = EXCLUDED.p256dh, auth = EXCLUDED.auth`;
  return Response.json({ ok: true });
}
