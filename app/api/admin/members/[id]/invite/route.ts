// POST /api/admin/members/:id/invite  body: { email? } → (re)send someone's invite, optionally fixing their email.
// Only for people who haven't set a password yet; after that they use "Forgot password?".
// Never for the admin account: an invite link signs in as that person, so it must never lead to admin rights.
import { sql } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isValidEmail, normalizeEmail } from "@/lib/password";
import { sendInvite } from "@/lib/invites";
import { parseId } from "@/lib/ids";

export async function POST(request: Request, ctx: RouteContext<"/api/admin/members/[id]/invite">) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const id = parseId((await ctx.params).id);
  if (id === null) return Response.json({ error: "Not found" }, { status: 404 });
  const body = await request.json().catch(() => null);
  const rows = await sql`SELECT id, name, email, is_admin, (password_hash IS NOT NULL) AS joined FROM members WHERE id = ${Number(id)} AND active`;
  const member = rows[0] as { id: number; name: string; email: string | null; is_admin: boolean; joined: boolean } | undefined;
  if (!member) return Response.json({ error: "Housemate not found" }, { status: 404 });
  if (member.is_admin) {
    return Response.json({ error: "The admin account can't be invited. Set your own email and password in Settings." }, { status: 403 });
  }
  if (member.joined) {
    return Response.json({ error: `${member.name} already has a password. They can use "Forgot password?" on the sign-in screen.` }, { status: 409 });
  }

  const email = body?.email !== undefined ? normalizeEmail(body.email) : member.email;
  if (!email || !isValidEmail(email)) return Response.json({ error: "Enter a valid email" }, { status: 400 });
  const taken = await sql`SELECT name FROM members WHERE email = ${email} AND id <> ${member.id}`;
  if (taken[0]) return Response.json({ error: `That email is already used by ${taken[0].name}` }, { status: 409 });
  if (email !== member.email) await sql`UPDATE members SET email = ${email} WHERE id = ${member.id}`;

  return Response.json(await sendInvite(request, { id: member.id, name: member.name, email }));
}
