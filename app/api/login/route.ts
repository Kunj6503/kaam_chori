// POST /api/login  body: { email, password } → log in
import { setSession } from "@/lib/session";
import { checkPassword, hashPassword, normalizeEmail } from "@/lib/password";
import { reserveAttempt, clearAttempts, LOCKED_MESSAGE } from "@/lib/lockout";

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

  // Use up one of the 5 tries BEFORE checking the password, so guesses sent all at once
  // can't slip past the lock.
  const attempt = await reserveAttempt(email);
  if (attempt === "locked") return Response.json({ error: LOCKED_MESSAGE }, { status: 429 });

  dummyHash ??= hashPassword("not-a-real-password");
  const member = attempt === "unknown" ? null : attempt;
  const correct = checkPassword(password, member?.password_hash ?? dummyHash);
  if (!member || !correct) {
    return Response.json({ error: WRONG }, { status: 401 });
  }

  await clearAttempts(member.id);
  await setSession(member.id, member.session_version);
  return Response.json({ member: { id: member.id, name: member.name, is_admin: member.is_admin } });
}
