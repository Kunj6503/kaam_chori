// POST /api/admin/members/:id/restore → undo "Remove": bring back someone who moved out.
// They rejoin at the end of the rotation with their old email and password (if they had one).
import { sql, transaction, LOCK } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { parseId } from "@/lib/ids";

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/members/[id]/restore">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  // Back at the end of the order, worked out inside the same locked transaction as adds and moves
  const results = await transaction([
    sql`SELECT pg_advisory_xact_lock(${LOCK.rotationOrder}, 0)`,
    sql`
      UPDATE members SET active = true, position = (SELECT COALESCE(MAX(position), 0) + 1 FROM members),
        failed_logins = 0, locked_until = NULL
      WHERE id = ${Number(id)} AND NOT active
      RETURNING id, name, (password_hash IS NOT NULL) AS joined`,
  ]);
  const restored = results[1] as { id: number; name: string; joined: boolean }[];
  if (restored.length === 0) return Response.json({ error: "Not found among moved-out housemates" }, { status: 404 });
  return Response.json({ member: restored[0] });
}
