// POST /api/turns/:id/unswap → undo an accepted swap: the week goes back to the person who
// gave it away, and their payback is cancelled. Allowed for the two people involved or the admin,
// while the week isn't finished and the payback hasn't been used yet.
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { prettyDate } from "@/lib/dates";
import { sendToEveryone } from "@/lib/push";
import { parseId } from "@/lib/ids";

export async function POST(_request: Request, ctx: RouteContext<"/api/turns/[id]/unswap">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const rows = await sql`
    SELECT t.id, t.member_id, t.slot_member_id, t.status, t.week_start::text AS week_start,
           p.id AS payback_id, p.member_id AS from_id, p.used_turn_id,
           a.name AS from_name, a.active AS from_active, b.name AS to_name
    FROM turns t
    JOIN paybacks p ON p.id = t.swap_payback_id
    JOIN members a ON a.id = p.member_id
    JOIN members b ON b.id = t.member_id
    WHERE t.id = ${Number(id)}`;
  const turn = rows[0];
  if (!turn) return Response.json({ error: "This week has no swap to undo" }, { status: 404 });
  if (me.id !== turn.member_id && me.id !== turn.from_id && !me.is_admin) {
    return Response.json({ error: "Only the two people in the swap (or the admin) can undo it" }, { status: 403 });
  }
  if (turn.status !== "pending") return Response.json({ error: "This week is already finished" }, { status: 409 });
  if (turn.used_turn_id) return Response.json({ error: "The payback week has already been scheduled" }, { status: 409 });
  if (!turn.from_active) {
    return Response.json({ error: `${turn.from_name} has moved out, so the week can't go back to them` }, { status: 409 });
  }

  await sql`
    UPDATE turns SET member_id = ${turn.from_id}, swapped = ${turn.from_id !== turn.slot_member_id}, swap_payback_id = NULL
    WHERE id = ${turn.id}`;
  await sql`DELETE FROM paybacks WHERE id = ${turn.payback_id}`;

  await sendToEveryone(
    { title: "↩️ Swap undone", body: `${turn.from_name} cleans the week of ${prettyDate(turn.week_start)} again.` },
    me.id
  );
  return Response.json({ turn: { id: turn.id, name: turn.from_name } });
}
