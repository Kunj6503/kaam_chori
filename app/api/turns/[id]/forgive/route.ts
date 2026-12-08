// POST /api/turns/:id/forgive → admin only: cancel a penalty.
// The pending penalty week becomes a normal week for whoever is next in order (as if the
// missed week had been done), the person owes nothing more, and the missed week shows as excused.
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { openPaybacks } from "@/lib/turns";
import { planNext, type Member } from "@/lib/rotation";
import { sendToEveryone } from "@/lib/push";
import { parseId } from "@/lib/ids";

export async function POST(_request: Request, ctx: RouteContext<"/api/turns/[id]/forgive">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const rows = await sql`
    SELECT t.id, t.member_id, t.slot_member_id, t.status, t.kind, t.week_start::text AS week_start, m.name
    FROM turns t JOIN members m ON m.id = t.member_id WHERE t.id = ${Number(id)}`;
  const turn = rows[0];
  if (!turn) return Response.json({ error: "Turn not found" }, { status: 404 });
  if (turn.status !== "pending" || turn.kind !== "penalty") {
    return Response.json({ error: "Only a penalty week that isn't finished can be forgiven" }, { status: 409 });
  }

  const members = (await sql`
    SELECT id, name, position, penalty_weeks_owed, active FROM members`) as Member[];
  const paybacks = await openPaybacks();
  const plan = planNext(members, turn as { member_id: number; slot_member_id: number }, 0, paybacks);

  // Only the tap that actually turns the penalty week into a normal one carries on.
  // A second tap at the same moment finds it isn't a penalty any more and stops here.
  const claimed = await sql`
    UPDATE turns SET member_id = ${plan.cleaner.id}, slot_member_id = ${plan.slot.id},
      kind = 'regular', swapped = ${plan.swapped}, swap_payback_id = NULL
    WHERE id = ${turn.id} AND status = 'pending' AND kind = 'penalty' AND member_id = ${turn.member_id}
    RETURNING id`;
  if (claimed.length === 0) {
    return Response.json({ error: "This penalty was already forgiven" }, { status: 409 });
  }
  if (plan.paybackIndex !== null) {
    await sql`UPDATE paybacks SET used_turn_id = ${turn.id} WHERE id = ${paybacks[plan.paybackIndex].id}`;
  }
  await sql`UPDATE members SET penalty_weeks_owed = 0 WHERE id = ${turn.member_id}`;
  // The missed week that caused it (and any penalty weeks before this one) → excused
  await sql`
    UPDATE turns SET excused = true
    WHERE member_id = ${turn.member_id} AND status = 'missed' AND week_start < ${turn.week_start}
      AND week_start >= (SELECT COALESCE(MAX(week_start), '1900-01-01') FROM turns
                         WHERE member_id = ${turn.member_id} AND status = 'missed' AND week_start < ${turn.week_start})`;

  await sendToEveryone({
    title: "Penalty forgiven",
    body: `The admin forgave ${turn.name}'s penalty. ${plan.cleaner.name} is up for the week of this turn.`,
  });
  return Response.json({ turn: { id: turn.id, name: plan.cleaner.name } });
}
