// POST /api/swaps/:id/cancel → the asker (or admin) withdraws a request
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { parseId } from "@/lib/ids";

export async function POST(_request: Request, ctx: RouteContext<"/api/swaps/[id]/cancel">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const rows = await sql`SELECT id, from_member_id, status FROM swap_requests WHERE id = ${Number(id)}`;
  const req = rows[0];
  if (!req) return Response.json({ error: "Swap request not found" }, { status: 404 });
  if (req.from_member_id !== me.id && !me.is_admin) {
    return Response.json({ error: "Only the person who asked can cancel" }, { status: 403 });
  }
  if (req.status !== "pending") {
    return Response.json({ error: "This request was already answered" }, { status: 409 });
  }
  await sql`UPDATE swap_requests SET status = 'cancelled' WHERE id = ${req.id}`;
  return Response.json({ request: { id: req.id, status: "cancelled" } });
}
