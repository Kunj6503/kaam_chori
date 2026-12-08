// GET  /api/admin/members → everyone, including people who moved out (admin only)
// POST /api/admin/members  body: { name, email } → add a housemate (or bring back someone who moved out) and email an invite.
//      New housemates are never admins (is_admin stays false).
import { connection } from "next/server";
import { sql, transaction, LOCK } from "@/lib/db";
import { requireAdmin } from "@/lib/admin";
import { isValidEmail, normalizeEmail } from "@/lib/password";
import { sendInvite } from "@/lib/invites";

export async function GET() {
  await connection();
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const members = await sql`
    SELECT m.id, m.name, m.position, m.is_admin, m.active, m.email, m.penalty_weeks_owed,
           (m.password_hash IS NOT NULL) AS joined,
           EXISTS (SELECT 1 FROM auth_tokens t WHERE t.member_id = m.id AND t.kind = 'invite'
                   AND t.used_at IS NULL AND t.expires_at > now()) AS invited
    FROM members m ORDER BY m.active DESC, m.position`;
  return Response.json({ members });
}

export async function POST(request: Request) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const body = await request.json().catch(() => null);
  const name = String(body?.name ?? "").trim();
  const email = normalizeEmail(body?.email);
  if (name.length < 1 || name.length > 30) {
    return Response.json({ error: "Name must be 1 to 30 characters" }, { status: 400 });
  }
  if (!isValidEmail(email)) return Response.json({ error: "Enter a valid email" }, { status: 400 });

  const existing = await sql`SELECT id, active FROM members WHERE lower(name) = lower(${name})`;
  if (existing[0]?.active) {
    return Response.json({ error: `${name} is already in the house` }, { status: 409 });
  }
  const taken = await sql`SELECT name FROM members WHERE email = ${email} AND id <> ${existing[0]?.id ?? 0}`;
  if (taken[0]) return Response.json({ error: `That email is already used by ${taken[0].name}` }, { status: 409 });

  // New people join at the end of the rotation. The position is worked out inside the same locked
  // transaction as the write, so two adds at once can't get the same place.
  const write = existing[0]
    ? // Moved out before and coming back: keep their history (and how their name is written), fresh account
      sql`
        UPDATE members SET active = true, email = ${email}, password_hash = NULL,
          position = (SELECT COALESCE(MAX(position), 0) + 1 FROM members),
          session_version = session_version + 1, failed_logins = 0, locked_until = NULL, penalty_weeks_owed = 0
        WHERE id = ${existing[0].id}
        RETURNING id, name, position`
    : sql`
        INSERT INTO members (name, position, email)
        SELECT ${name}, COALESCE(MAX(position), 0) + 1, ${email} FROM members
        RETURNING id, name, position`;

  let member: { id: number; name: string; position: number };
  try {
    const results = await transaction([sql`SELECT pg_advisory_xact_lock(${LOCK.rotationOrder}, 0)`, write]);
    member = (results[1] as typeof member[])[0];
  } catch (error) {
    // Added twice at the same moment: the second one hits the unique name or email
    if ((error as { code?: string }).code === "23505") {
      return Response.json({ error: `${name} is already in the house, or that email is taken` }, { status: 409 });
    }
    throw error;
  }
  const invite = await sendInvite(request, { id: member.id, name: member.name, email });
  return Response.json({ member, ...invite });
}
