// DELETE /api/notes/:id → admin only: remove a post (e.g. if it's rude)
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { parseId } from "@/lib/ids";

export async function DELETE(_request: Request, ctx: RouteContext<"/api/notes/[id]">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  if (!me.is_admin) return Response.json({ error: "Only the admin can remove posts" }, { status: 403 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const deleted = await sql`DELETE FROM notes WHERE id = ${Number(id)} RETURNING id`;
  if (deleted.length === 0) return Response.json({ error: "Post not found" }, { status: 404 });
  return Response.json({ ok: true });
}
