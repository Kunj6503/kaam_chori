// GET /api/turns/history (signed in) → the last 20 finished weeks, newest first
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function GET() {
  await connection();
  if (!(await getSessionMember())) return Response.json({ error: "Not logged in" }, { status: 401 });
  try {
    const turns = await sql`
      SELECT t.id, m.id AS member_id, m.name, s.name AS slot_name, t.week_start::text AS week_start, t.kind, t.status, t.extended, t.swapped, t.excused, t.done_at,
             (t.done_at AT TIME ZONE 'America/Toronto')::date::text AS done_day
      FROM turns t
      JOIN members m ON m.id = t.member_id
      JOIN members s ON s.id = t.slot_member_id
      WHERE t.status <> 'pending'
      ORDER BY t.week_start DESC
      LIMIT 20`;
    return Response.json({ turns });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Could not load history" }, { status: 500 });
  }
}
