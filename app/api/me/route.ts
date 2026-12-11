// GET /api/me → who is logged in on this phone, and how many updates they haven't seen
import { connection } from "next/server";
import { clearSession, getSessionMember, renewSession } from "@/lib/session";
import { unreadCount } from "@/lib/activity";

export async function GET() {
  await connection();
  const member = await getSessionMember();
  if (!member) {
    // An old cookie (password changed elsewhere, removed from the house): delete it, so proxy.ts
    // sends this phone straight to /login next time instead of flashing the home screen first.
    await clearSession();
    return Response.json({ error: "Not logged in" }, { status: 401 });
  }
  await renewSession(); // every app open restarts the 400 days, so you stay logged in
  return Response.json({ member, unread: await unreadCount(member.id) });
}
