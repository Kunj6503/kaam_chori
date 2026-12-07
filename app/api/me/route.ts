// GET /api/me → who is logged in on this phone, and how many updates they haven't seen
import { connection } from "next/server";
import { getSessionMember, renewSession } from "@/lib/session";
import { unreadCount } from "@/lib/activity";

export async function GET() {
  await connection();
  const member = await getSessionMember();
  if (!member) {
    return Response.json({ error: "Not logged in" }, { status: 401 });
  }
  await renewSession(); // every app open restarts the 400 days, so you stay logged in
  return Response.json({ member, unread: await unreadCount(member.id) });
}
