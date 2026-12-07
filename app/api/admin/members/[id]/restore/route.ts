// POST /api/admin/members/:id/restore → undo "Remove": bring back someone who moved out.
// They rejoin at the end of the rotation with their old email and password (if they had one).
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";

export async function POST(_request: Request, ctx: RouteContext<"/api/admin/members/[id]/restore">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const { id } = await ctx.params;
  const max = await sql`SELECT COALESCE(MAX(position), 0)::int AS max FROM members`;
  const restored = await sql`
    UPDATE members SET active = true, position = ${max[0].max + 1}, failed_logins = 0, locked_until = NULL
    WHERE id = ${Number(id)} AND NOT active
    RETURNING id, name, (password_hash IS NOT NULL) AS joined`;
  if (restored.length === 0) return Response.json({ error: "Not found among moved-out housemates" }, { status: 404 });
  return Response.json({ member: restored[0] });
}
