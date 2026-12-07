// POST /api/admin/members/:id/remove → someone moved out.
// They're logged out, stop getting reminders and leave the rotation. Their history stays.
// If it's their week right now, the next person in order takes it.
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { sendToMembers } from "@/lib/push";

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/members/[id]/remove">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const { id } = await ctx.params;
  const memberId = Number(id);
  if (memberId === me.id) {
    return Response.json({ error: "You can't remove yourself (you're the admin)" }, { status: 400 });
  }

  const removed = await sql`
    UPDATE members SET active = false, penalty_weeks_owed = 0, session_version = session_version + 1
    WHERE id = ${memberId} AND active
    RETURNING id, name, position`;
  if (removed.length === 0) return Response.json({ error: "Housemate not found" }, { status: 404 });
  const person = removed[0];

  await sql`DELETE FROM push_subscriptions WHERE member_id = ${memberId}`;
  await sql`
    UPDATE swap_requests SET status = 'cancelled'
    WHERE status = 'pending' AND (from_member_id = ${memberId} OR to_member_id = ${memberId})`;

  // Their week right now? Give it to the next active person in order.
  const pending = await sql`SELECT id FROM turns WHERE status = 'pending' AND member_id = ${memberId}`;
  let takenBy: string | null = null;
  if (pending[0]) {
    const next = await sql`
      SELECT id, name FROM members WHERE active
      ORDER BY (position > ${person.position}) DESC, position
      LIMIT 1`;
    if (next[0]) {
      await sql`
        UPDATE turns SET member_id = ${next[0].id}, slot_member_id = ${next[0].id}, swapped = false
        WHERE id = ${pending[0].id}`;
      takenBy = next[0].name;
      await sendToMembers([next[0].id], {
        title: "🧹 You're on cleaning duty this week",
        body: `${person.name} moved out, so it's your turn now.`,
      });
    }
  }

  return Response.json({ member: { id: memberId, active: false }, takenBy });
}
