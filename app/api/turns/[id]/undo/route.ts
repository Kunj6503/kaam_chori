// POST /api/turns/:id/undo → "Done" was tapped by mistake: the week goes back to not done.
// Removes the next week's turn that "Done" created and gives back anything it used
// (a penalty week or a swap payback). Allowed for the cleaner or the admin, until the
// week's deadline, and only while next week hasn't been swapped.
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { todayInHouse, addDays, deadlineFor } from "@/lib/dates";
import { sendToEveryone } from "@/lib/push";

type TurnRow = {
  id: number;
  member_id: number;
  name: string;
  week_start: string;
  status: string;
  extended_until: string | null;
};

export async function POST(_request: Request, ctx: RouteContext<"/api/turns/[id]/undo">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const { id } = await ctx.params;
  const rows = (await sql`
    SELECT t.id, t.member_id, m.name, t.week_start::text AS week_start, t.status,
           t.extended_until::text AS extended_until
    FROM turns t JOIN members m ON m.id = t.member_id
    WHERE t.id = ${Number(id)}`) as TurnRow[];
  const turn = rows[0];
  if (!turn) return Response.json({ error: "Turn not found" }, { status: 404 });
  if (turn.member_id !== me.id && !me.is_admin) {
    return Response.json({ error: `Only ${turn.name} (or the admin) can undo this` }, { status: 403 });
  }
  if (turn.status !== "done" && turn.status !== "late") {
    return Response.json({ error: "This week isn't marked done" }, { status: 409 });
  }
  if (todayInHouse() > deadlineFor(turn.week_start, turn.extended_until)) {
    return Response.json({ error: "Too late to undo: the deadline has passed" }, { status: 400 });
  }

  // The next week's turn that "Done" created
  const nextRows = await sql`
    SELECT id, member_id, kind, status, swapped FROM turns
    WHERE week_start = ${addDays(turn.week_start, 7)}`;
  const next = nextRows[0];
  if (next) {
    if (next.status !== "pending") {
      return Response.json({ error: "Next week is already finished" }, { status: 409 });
    }
    const usedPayback = await sql`SELECT id FROM paybacks WHERE used_turn_id = ${next.id}`;
    const acceptedSwap = await sql`SELECT id FROM swap_requests WHERE turn_id = ${next.id} AND status = 'accepted'`;
    // swapped but not because of a payback = someone swapped next week afterwards
    if (acceptedSwap.length > 0 || (next.swapped && usedPayback.length === 0)) {
      return Response.json({ error: "Can't undo: next week has already been swapped" }, { status: 409 });
    }

    // Give back what creating it used up
    if (next.kind === "penalty") {
      await sql`UPDATE members SET penalty_weeks_owed = penalty_weeks_owed + 1 WHERE id = ${next.member_id}`;
    }
    await sql`UPDATE paybacks SET used_turn_id = NULL WHERE used_turn_id = ${next.id}`;
    await sql`DELETE FROM turns WHERE id = ${next.id}`; // its pending swap requests go with it
  }

  await sql`UPDATE turns SET status = 'pending', done_at = NULL, checklist = NULL WHERE id = ${turn.id}`;
  await sendToEveryone(
    { title: "↩️ Cleaning not done after all", body: `${turn.name}'s week was marked done by mistake. It's open again.` },
    me.id
  );
  return Response.json({ turn: { id: turn.id, status: "pending" } });
}
