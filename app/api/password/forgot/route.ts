// POST /api/password/forgot  body: { email } → email a reset link (or a fresh invite, if they never set a password).
// Always answers the same way, and equally fast, so it can't be used to find out who has an account:
// the answer is sent first, and the link is made and emailed afterwards with `after()`.
import { after } from "next/server";
import { sql } from "@/lib/db";
import { normalizeEmail } from "@/lib/password";
import { createTokenUnlessRecent } from "@/lib/tokens";
import { linkFor, sendLinkEmail } from "@/lib/email";

const ANSWER = "If that email belongs to a housemate, a link is on its way. Check your inbox (and spam).";

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  if (!email) return Response.json({ error: "Enter your email" }, { status: 400 });

  const rows = await sql`SELECT id, name, (password_hash IS NOT NULL) AS joined FROM members WHERE email = ${email} AND active`;
  const member = rows[0] as { id: number; name: string; joined: boolean } | undefined;
  if (member) {
    after(async () => {
      try {
        const kind = member.joined ? "reset" : "invite";
        const token = await createTokenUnlessRecent(member.id, kind); // null = one was sent in the last 2 minutes
        if (token) await sendLinkEmail(email, kind, member.name, linkFor(request, token));
      } catch (error) {
        console.error("Forgot password: could not send the link", error);
      }
    });
  }
  return Response.json({ ok: true, message: ANSWER });
}
