// POST /api/push/test → send a test notification to your own phone(s)
import { getSessionMember } from "@/lib/session";
import { sendToMembers } from "@/lib/push";

export async function POST() {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });
  const sent = await sendToMembers([me.id], {
    title: "🧹 Test reminder",
    body: `Hi ${me.name}, reminders are working on this phone.`,
  }, { log: false });
  if (sent === 0) {
    return Response.json({ error: "No phone with reminders turned on" }, { status: 404 });
  }
  return Response.json({ sent });
}
