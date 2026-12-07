// POST /api/swaps/:id/respond  body: { accept: true | false }
// Accepted: the asked person cleans this week; the asker owes them their next turn (a "payback").
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { prettyDate } from "@/lib/dates";
import { sendToMembers } from "@/lib/push";
import { applySwap } from "@/lib/swaps";

export async function POST(request: Request, ctx: RouteContext<"/api/swaps/[id]/respond">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const accept = body?.accept === true;

  const rows = await sql`
    SELECT r.id, r.turn_id, r.from_member_id, r.to_member_id, r.status,
           f.name AS from_name, t2.name AS to_name,
           t.member_id AS turn_member_id, t.status AS turn_status, t.week_start::text AS week_start
    FROM swap_requests r
    JOIN members f ON f.id = r.from_member_id
    JOIN members t2 ON t2.id = r.to_member_id
    JOIN turns t ON t.id = r.turn_id
    WHERE r.id = ${Number(id)}`;
  const req = rows[0];
  if (!req) return Response.json({ error: "Swap request not found" }, { status: 404 });
  if (req.to_member_id !== me.id && !me.is_admin) {
    return Response.json({ error: `Only ${req.to_name} (or the admin) can answer this` }, { status: 403 });
  }
  if (req.status !== "pending") {
    return Response.json({ error: "This request was already answered" }, { status: 409 });
  }

  if (!accept) {
    await sql`UPDATE swap_requests SET status = 'declined' WHERE id = ${req.id}`;
    await sendToMembers([req.from_member_id], {
      title: "Swap declined",
      body: `${req.to_name} can't take the week of ${prettyDate(req.week_start)}.`,
    });
    return Response.json({ request: { id: req.id, status: "declined" } });
  }

  // The week must still be open and still belong to the asker
  if (req.turn_status !== "pending" || req.turn_member_id !== req.from_member_id) {
    await sql`UPDATE swap_requests SET status = 'cancelled' WHERE id = ${req.id}`;
    return Response.json({ error: "This week has already changed, so the swap was cancelled" }, { status: 409 });
  }

  const ok = await applySwap(req.turn_id, req.from_member_id, req.to_member_id);
  if (!ok) {
    return Response.json({ error: "This week has already changed" }, { status: 409 });
  }
  await sql`UPDATE swap_requests SET status = 'accepted' WHERE id = ${req.id}`;
  return Response.json({ request: { id: req.id, status: "accepted" } });
}
