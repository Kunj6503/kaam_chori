// POST /api/login  body: { email, password } → log in
import { sql } from "@/lib/db";
import { setSession } from "@/lib/session";
import { checkPassword, hashPassword, normalizeEmail } from "@/lib/password";

type LoginRow = {
  id: number;
  name: string;
  is_admin: boolean;
  password_hash: string | null;
  session_version: number;
  locked: boolean;
};

// Same message for "no such email" and "wrong password", so the login form can't be used
// to find out who has an account.
const WRONG = "Wrong email or password";
// Checked when the email is unknown, so every login takes the same time (timing can't reveal accounts either)
let dummyHash: string | null = null;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const email = normalizeEmail(body?.email);
  const password = String(body?.password ?? "");
  if (!email || !password) {
    return Response.json({ error: "Enter your email and password" }, { status: 400 });
  }

  const rows = (await sql`
    SELECT id, name, is_admin, password_hash, session_version,
           (locked_until IS NOT NULL AND locked_until > now()) AS locked
    FROM members WHERE email = ${email} AND active`) as LoginRow[];
  const member = rows[0];

  if (member?.locked) {
    return Response.json({ error: "Too many wrong tries. Try again in 15 minutes, or reset your password." }, { status: 429 });
  }
  dummyHash ??= hashPassword("not-a-real-password");
  const correct = checkPassword(password, member?.password_hash ?? dummyHash);
  if (!member || !correct) {
    if (member) {
      // 5 wrong tries in a row → locked for 15 minutes
      await sql`
        UPDATE members SET
          failed_logins = CASE WHEN failed_logins + 1 >= 5 THEN 0 ELSE failed_logins + 1 END,
          locked_until  = CASE WHEN failed_logins + 1 >= 5 THEN now() + interval '15 minutes' ELSE locked_until END
        WHERE id = ${member.id}`;
    }
    return Response.json({ error: WRONG }, { status: 401 });
  }

  await sql`UPDATE members SET failed_logins = 0, locked_until = NULL WHERE id = ${member.id}`;
  await setSession(member.id, member.session_version);
  return Response.json({ member: { id: member.id, name: member.name, is_admin: member.is_admin } });
}
