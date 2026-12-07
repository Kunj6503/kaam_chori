// GET /api/me/profile → your profile: name, role, and your cleaning record
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function GET() {
  await connection();
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const stats = await sql`
    SELECT
      COUNT(*) FILTER (WHERE status IN ('done', 'late'))::int AS cleaned,
      COUNT(*) FILTER (WHERE status = 'done')::int AS on_time,
      COUNT(*) FILTER (WHERE status = 'late')::int AS late,
      COUNT(*) FILTER (WHERE status = 'missed' AND NOT excused)::int AS missed
    FROM turns WHERE member_id = ${me.id}`;

  // Your own streak: your finished weeks in a row, newest first, until a miss
  const recent = (await sql`
    SELECT status FROM turns WHERE member_id = ${me.id} AND status <> 'pending'
    ORDER BY week_start DESC LIMIT 52`) as { status: string }[];
  let streak = 0;
  for (const t of recent) {
    if (t.status === "missed") break;
    streak++;
  }

  // How you sign in: your email, and whether you've set a password yet
  const acct = await sql`SELECT email, (password_hash IS NOT NULL) AS has_password FROM members WHERE id = ${me.id}`;

  return Response.json({ member: me, account: acct[0], stats: { ...stats[0], streak } });
}
