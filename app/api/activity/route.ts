// GET /api/activity → your 100 most recent updates (swaps, cleaning done, penalties, ...) and how many are new
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { unreadCount } from "@/lib/activity";

export async function GET() {
  await connection();
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const seen = await sql`SELECT last_seen_activity_id AS id FROM members WHERE id = ${me.id}`;
  const lastSeen = seen[0]?.id ?? 0;

  // Board updates only get their day, so timing can't give the writer away
  const items = await sql`
    SELECT id, title, body, anonymous,
           CASE WHEN anonymous THEN NULL ELSE created_at END AS created_at,
           (created_at AT TIME ZONE 'America/Toronto')::date::text AS created_day
    FROM activity
    WHERE (member_id IS NULL AND except_member_id IS DISTINCT FROM ${me.id}) OR member_id = ${me.id}
    ORDER BY id DESC
    LIMIT 100`;

  return Response.json({
    items: items.map((i) => ({ ...i, unread: i.id > lastSeen })),
    unread: await unreadCount(me.id), // the same number as the bell badge, even past the 100 shown
  });
}
