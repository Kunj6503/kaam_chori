// POST /api/notes/:id/replies  body: { body } → anonymous reply
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { cleanText, MAX_LENGTH } from "@/lib/notes";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/notes/[id]/replies">) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const data = await request.json().catch(() => null);
  const body = cleanText(data?.body);
  if (!body) return Response.json({ error: `Write something (max ${MAX_LENGTH} characters)` }, { status: 400 });

  const note = await sql`SELECT id FROM notes WHERE id = ${Number(id)}`;
  if (note.length === 0) return Response.json({ error: "Post not found" }, { status: 404 });

  const inserted = await sql`INSERT INTO note_replies (note_id, body) VALUES (${Number(id)}, ${body}) RETURNING id`;
  return Response.json({ reply: { id: inserted[0].id } });
}
