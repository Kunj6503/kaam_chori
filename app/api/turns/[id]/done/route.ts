// POST /api/turns/:id/done → mark a turn as cleaned (by the person on duty, or the admin)
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { todayInHouse, addDays, deadlineFor, prettyDate } from "@/lib/dates";
import { createNextTurn, closeOverdueTurns } from "@/lib/turns";
import { sendToEveryone } from "@/lib/push";
import { checklistFor } from "@/lib/checklist";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/turns/[id]/done">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const today = todayInHouse();
  await closeOverdueTurns(today);

  const rows = await sql`
    SELECT t.id, t.member_id, t.slot_member_id, t.week_start::text AS week_start, t.status, t.extended_until::text AS extended_until, m.name
    FROM turns t JOIN members m ON m.id = t.member_id
    WHERE t.id = ${Number(id)}`;
  const turn = rows[0] as
    | { id: number; member_id: number; slot_member_id: number; week_start: string; status: string; extended_until: string | null; name: string }
    | undefined;
  if (!turn) return Response.json({ error: "Turn not found" }, { status: 404 });

  if (turn.member_id !== me.id && !me.is_admin) {
    return Response.json({ error: `Only ${turn.name} (or the admin) can mark this done` }, { status: 403 });
  }
  if (turn.status !== "pending") {
    return Response.json({ error: "This week is already finished" }, { status: 409 });
  }
  if (today < turn.week_start) {
    return Response.json({ error: `This week starts ${prettyDate(turn.week_start)}` }, { status: 400 });
  }
  if (today > deadlineFor(turn.week_start, turn.extended_until)) {
    return Response.json({ error: "The deadline has passed. Ask the admin to extend it." }, { status: 400 });
  }

  // Every task on the checklist must be ticked
  const body = await request.json().catch(() => null);
  const ticked: string[] = Array.isArray(body?.checklist) ? body.checklist.map(String) : [];
  const required = checklistFor(turn.name).map((item) => item.id);
  if (!required.every((id) => ticked.includes(id))) {
    return Response.json({ error: "Tick every task on the checklist first" }, { status: 400 });
  }

  // Finished after Monday (only possible with an extension) = late
  const status = today > addDays(turn.week_start, 3) ? "late" : "done";
  const updated = await sql`
    UPDATE turns SET status = ${status}, done_at = now(), checklist = ${required}
    WHERE id = ${turn.id} AND status = 'pending'
    RETURNING id`;
  if (updated.length === 0) {
    return Response.json({ error: "This week is already finished" }, { status: 409 });
  }

  const next = await createNextTurn(turn);
  await sendToEveryone(
    {
      title: `✅ ${turn.name} is done with cleaning`,
      body: `Kitchen and hall mopped, bathroom and microwave cleaned, garbage out. Next up: ${next.name}, from ${prettyDate(next.week_start)}.`,
    },
    me.id
  );

  return Response.json({ turn: { id: turn.id, status }, next });
}
