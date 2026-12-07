// POST /api/activity/seen → clear the badge: everything up to now counts as seen
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function POST() {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  await sql`
    UPDATE members SET last_seen_activity_id = (SELECT COALESCE(MAX(id), 0) FROM activity)
    WHERE id = ${me.id}`;
  return Response.json({ ok: true });
}
