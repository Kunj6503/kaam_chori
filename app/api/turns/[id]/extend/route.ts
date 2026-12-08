// POST /api/turns/:id/extend  body: { until: "2026-12-09" } → admin only: move the deadline to that day
//                             body: { until: null }         → admin only: remove the extension (undo)
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { todayInHouse, addDays, latestExtension, prettyDate } from "@/lib/dates";
import { sendToMembers } from "@/lib/push";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/turns/[id]/extend">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  if (!me.is_admin) return Response.json({ error: "Only the admin can extend" }, { status: 403 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await request.json().catch(() => null);
  const until: string | null = body?.until ?? null;

  const rows = await sql`
    SELECT id, member_id, week_start::text AS week_start, status, extended_until::text AS extended_until
    FROM turns WHERE id = ${Number(id)}`;
  const turn = rows[0];
  if (!turn) return Response.json({ error: "Turn not found" }, { status: 404 });
  if (turn.status !== "pending") return Response.json({ error: "This week is already finished" }, { status: 409 });

  const today = todayInHouse();

  // Undo
  if (until === null) {
    if (!turn.extended_until) return Response.json({ error: "This week isn't extended" }, { status: 409 });
    // After Tuesday, going back to a Monday deadline would make the week missed on the spot
    if (today > addDays(turn.week_start, 4)) {
      return Response.json({ error: "Too late to remove: the week would be marked missed right away. Pick another day instead." }, { status: 400 });
    }
    await sql`UPDATE turns SET extended_until = NULL, extended = false WHERE id = ${turn.id}`;
    await sendToMembers([turn.member_id], {
      title: "Extension removed",
      body: "The admin removed your extension. The deadline is Monday again.",
    });
    return Response.json({ turn: { id: turn.id, extended_until: null } });
  }

  // Extend: Tuesday at the earliest, Thursday at the latest, and not a day already gone
  const earliest = addDays(turn.week_start, 4);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until < earliest || until > latestExtension(turn.week_start)) {
    return Response.json({ error: "Pick Tuesday, Wednesday or Thursday" }, { status: 400 });
  }
  if (until < today) return Response.json({ error: "That day has already passed" }, { status: 400 });
  // Without an extension the week is marked missed on Wednesday, so a new extension must be set by Tuesday
  if (!turn.extended_until && today > earliest) {
    return Response.json({ error: "Too late to extend: this week was due Monday" }, { status: 400 });
  }

  await sql`UPDATE turns SET extended_until = ${until}, extended = true WHERE id = ${turn.id}`;
  await sendToMembers([turn.member_id], {
    title: `Deadline extended to ${prettyDate(until)}`,
    body: "The admin gave you more time. It will show as 'late' in the history.",
  });
  return Response.json({ turn: { id: turn.id, extended_until: until } });
}
