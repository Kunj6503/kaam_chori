// GET /api/avatars → { avatars: { [memberId]: version } } for everyone who has a profile picture
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";

export async function GET() {
  await connection();
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  const rows = (await sql`SELECT id, avatar_version FROM members WHERE avatar IS NOT NULL`) as { id: number; avatar_version: number }[];
  return Response.json({ avatars: Object.fromEntries(rows.map((r) => [r.id, r.avatar_version])) });
}
