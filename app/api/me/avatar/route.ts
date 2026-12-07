// POST   /api/me/avatar  body: the image file itself (any common type) → set your profile picture
// DELETE /api/me/avatar → remove it (back to your initial)
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { makeAvatar, MAX_UPLOAD_BYTES } from "@/lib/avatar-image";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const declared = Number(request.headers.get("content-length") ?? 0);
  if (declared > MAX_UPLOAD_BYTES) return Response.json({ error: "That photo is too big. Try another one." }, { status: 413 });
  const input = Buffer.from(await request.arrayBuffer());
  if (input.length === 0) return Response.json({ error: "No photo received" }, { status: 400 });
  if (input.length > MAX_UPLOAD_BYTES) return Response.json({ error: "That photo is too big. Try another one." }, { status: 413 });

  const avatar = await makeAvatar(input);
  if (!avatar) return Response.json({ error: "That file isn't a photo we can use. Try a JPG or PNG." }, { status: 400 });

  const rows = await sql`
    UPDATE members SET avatar = ${avatar}, avatar_version = avatar_version + 1
    WHERE id = ${me.id} RETURNING avatar_version`;
  return Response.json({ version: rows[0].avatar_version });
}

export async function DELETE() {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  await sql`UPDATE members SET avatar = NULL, avatar_version = avatar_version + 1 WHERE id = ${me.id}`;
  return Response.json({ ok: true });
}
