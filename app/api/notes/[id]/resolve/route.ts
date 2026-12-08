// POST /api/notes/:id/resolve  body: { resolved: true | false } → anyone can mark sorted / reopen
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/resolve">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const data = await request.json().catch(() => null);
  const resolved = data?.resolved === true;
  const updated = await sql`UPDATE notes SET resolved = ${resolved} WHERE id = ${Number(id)} RETURNING id`;
  if (updated.length === 0) return Response.json({ error: "Post not found" }, { status: 404 });
  return Response.json({ note: { id: Number(id), resolved } });
}
