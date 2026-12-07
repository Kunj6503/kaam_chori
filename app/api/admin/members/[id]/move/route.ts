// POST /api/admin/members/:id/move  body: { direction: "up" | "down" } → change the rotation order
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";

export async function POST(request: Request, ctx: RouteContext<"/api/admin/members/[id]/move">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const { id } = await ctx.params;
  const body = await request.json().catch(() => null);
  const direction = body?.direction;
  if (direction !== "up" && direction !== "down") {
    return Response.json({ error: "direction must be up or down" }, { status: 400 });
  }

  const members = (await sql`
    SELECT id, position FROM members WHERE active ORDER BY position`) as { id: number; position: number }[];
  const index = members.findIndex((m) => m.id === Number(id));
  if (index === -1) return Response.json({ error: "Housemate not found" }, { status: 404 });

  const other = members[direction === "up" ? index - 1 : index + 1];
  if (!other) return Response.json({ error: "Already at the " + (direction === "up" ? "top" : "bottom") }, { status: 400 });

  // Swap the two positions
  const current = members[index];
  await sql`UPDATE members SET position = ${other.position} WHERE id = ${current.id}`;
  await sql`UPDATE members SET position = ${current.position} WHERE id = ${other.id}`;
  return Response.json({ ok: true });
}
