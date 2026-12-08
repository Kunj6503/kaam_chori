// "5 wrong passwords in a row → locked for 15 minutes", safe against guesses sent all at once.
// Each try is reserved in ONE database statement before the password is checked: the 5th
// reservation sets the lock straight away, so a 6th request (even a parallel one) is refused.
// A correct password clears the count (and the early lock) again.
import { sql } from "./db";

export const MAX_TRIES = 5;
export const LOCKED_MESSAGE = "Too many wrong tries. Try again in 15 minutes, or reset your password.";

export type Reserved = {
  id: number;
  name: string;
  is_admin: boolean;
  password_hash: string | null;
  session_version: number;
};

type Row = Omit<Reserved, "id"> & { found: number; id: number | null };

// One round trip whether or not the email exists, so timing doesn't reveal accounts.
// Returns the person (try reserved), "locked", or "unknown" (no such active email).
export async function reserveAttempt(email: string): Promise<Reserved | "locked" | "unknown"> {
  const rows = (await sql`
    WITH target AS (SELECT id FROM members WHERE email = ${email} AND active),
    reserved AS (
      UPDATE members m SET
        failed_logins = CASE WHEN m.locked_until <= now() THEN 1 ELSE m.failed_logins + 1 END,
        locked_until = CASE
          WHEN m.locked_until <= now() THEN NULL
          WHEN m.failed_logins + 1 >= ${MAX_TRIES} THEN now() + interval '15 minutes'
          ELSE m.locked_until END
      FROM target
      WHERE m.id = target.id AND (m.locked_until IS NULL OR m.locked_until <= now())
      RETURNING m.id, m.name, m.is_admin, m.password_hash, m.session_version
    )
    SELECT (SELECT count(*) FROM target)::int AS found, r.*
    FROM (SELECT 1) one LEFT JOIN reserved r ON true`) as Row[];
  const row = rows[0];
  if (!row || row.found === 0) return "unknown";
  if (row.id === null) return "locked";
  return { ...row, id: row.id };
}

// Same, for someone already signed in (Change password: guessing the current password)
export async function reserveAttemptById(memberId: number): Promise<"ok" | "locked"> {
  const rows = await sql`
    UPDATE members SET
      failed_logins = CASE WHEN locked_until <= now() THEN 1 ELSE failed_logins + 1 END,
      locked_until = CASE
        WHEN locked_until <= now() THEN NULL
        WHEN failed_logins + 1 >= ${MAX_TRIES} THEN now() + interval '15 minutes'
        ELSE locked_until END
    WHERE id = ${memberId} AND (locked_until IS NULL OR locked_until <= now())
    RETURNING id`;
  return rows.length > 0 ? "ok" : "locked";
}

// Right password: start counting from zero again
export async function clearAttempts(memberId: number) {
  await sql`UPDATE members SET failed_logins = 0, locked_until = NULL WHERE id = ${memberId}`;
}
