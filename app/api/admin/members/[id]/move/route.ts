// POST /api/admin/members/:id/move  body: { direction: "up" | "down" } → change the rotation order
// Done in one locked transaction: the order is read and rewritten as 1, 2, 3, … with the two people
// swapped, so two taps at once can't leave two people on the same position.
import { sql, transaction, LOCK } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/admin/members/[id]/move">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const memberId = Number(id);
  const body = await request.json().catch(() => null);
  const direction = body?.direction;
  if (direction !== "up" && direction !== "down") {
    return Response.json({ error: "direction must be up or down" }, { status: 400 });
  }
  const step = direction === "up" ? -1 : 1;

  const results = await transaction([
    sql`SELECT pg_advisory_xact_lock(${LOCK.rotationOrder}, 0)`,
    sql`
      WITH ordered AS (
        SELECT id, row_number() OVER (ORDER BY position, id)::int AS rn FROM members WHERE active),
      mover AS (SELECT rn FROM ordered WHERE id = ${memberId}),
      neighbour AS (SELECT o.rn FROM ordered o, mover WHERE o.rn = mover.rn + ${step}),
      changed AS (
        UPDATE members m SET position = CASE
            WHEN o.rn = (SELECT rn FROM mover) THEN (SELECT rn FROM neighbour)
            WHEN o.rn = (SELECT rn FROM neighbour) THEN (SELECT rn FROM mover)
            ELSE o.rn END
        FROM ordered o
        WHERE m.id = o.id AND EXISTS (SELECT 1 FROM neighbour)
        RETURNING m.id)
      SELECT (SELECT count(*) FROM mover)::int AS found, (SELECT count(*) FROM changed)::int AS moved`,
  ]);
  const { found, moved } = (results[1] as { found: number; moved: number }[])[0];
  if (!found) return Response.json({ error: "Housemate not found" }, { status: 404 });
  if (!moved) return Response.json({ error: "Already at the " + (direction === "up" ? "top" : "bottom") }, { status: 400 });
  return Response.json({ ok: true });
}
