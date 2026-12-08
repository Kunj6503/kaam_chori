// One-time links for invites and password resets.
// The link holds a long random token; the database keeps only its SHA-256 hash.
// Each link works once, and making a new one cancels the older unused ones of the same kind.
import { createHash, randomBytes } from "node:crypto";
import { sql, transaction, LOCK } from "./db";

export type TokenKind = "invite" | "reset";
const LIFETIME: Record<TokenKind, string> = { invite: "7 days", reset: "1 hour" };

const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

export async function createToken(memberId: number, kind: TokenKind): Promise<string> {
  const token = randomBytes(32).toString("base64url");
  await sql`UPDATE auth_tokens SET used_at = now() WHERE member_id = ${memberId} AND kind = ${kind} AND used_at IS NULL`;
  await sql`
    INSERT INTO auth_tokens (member_id, kind, token_hash, expires_at)
    VALUES (${memberId}, ${kind}, ${hashToken(token)}, now() + ${LIFETIME[kind]}::interval)`;
  return token;
}

// "Forgot password": a new link, unless this person already got one in the last 2 minutes
// (stops email floods). Check and insert run in one locked transaction, so requests sent at
// the same moment can't each make a link. Returns the token, or null if it's too soon.
export async function createTokenUnlessRecent(memberId: number, kind: TokenKind): Promise<string | null> {
  const token = randomBytes(32).toString("base64url");
  const hash = hashToken(token);
  const results = await transaction([
    sql`SELECT pg_advisory_xact_lock(${LOCK.links}, ${memberId})`,
    sql`
      INSERT INTO auth_tokens (member_id, kind, token_hash, expires_at)
      SELECT ${memberId}, ${kind}, ${hash}, now() + ${LIFETIME[kind]}::interval
      WHERE NOT EXISTS (
        SELECT 1 FROM auth_tokens
        WHERE member_id = ${memberId} AND kind = ${kind} AND created_at > now() - interval '2 minutes')
      RETURNING id`,
    // Only if the new link was made: older unused links of this kind stop working
    sql`
      UPDATE auth_tokens SET used_at = now()
      WHERE member_id = ${memberId} AND kind = ${kind} AND used_at IS NULL AND token_hash <> ${hash}
        AND EXISTS (SELECT 1 FROM auth_tokens WHERE token_hash = ${hash})`,
  ]);
  return (results[1] as unknown[]).length > 0 ? token : null;
}

export type TokenInfo = { id: number; kind: TokenKind; member_id: number; name: string; email: string };

// A link that still works: not used, not expired, person still in the house
export async function findToken(token: string): Promise<TokenInfo | null> {
  if (!token || token.length > 100) return null;
  const rows = (await sql`
    SELECT t.id, t.kind, t.member_id, m.name, m.email
    FROM auth_tokens t JOIN members m ON m.id = t.member_id
    WHERE t.token_hash = ${hashToken(token)} AND t.used_at IS NULL AND t.expires_at > now() AND m.active`) as TokenInfo[];
  return rows[0] ?? null;
}

// Mark it used. Returns false if someone used it at the same moment.
export async function spendToken(id: number): Promise<boolean> {
  const rows = await sql`UPDATE auth_tokens SET used_at = now() WHERE id = ${id} AND used_at IS NULL RETURNING id`;
  return rows.length > 0;
}
