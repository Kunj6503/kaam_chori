// Shared helper for admin-only routes
import { getSessionMember, type SessionMember } from "./session";

export async function requireAdmin(): Promise<SessionMember | Response> {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  if (!me.is_admin) return Response.json({ error: "Only the admin can do this" }, { status: 403 });
  return me;
}
