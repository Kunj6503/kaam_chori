// One-time links for invites and password resets.
// The link holds a long random token; the database keeps only its SHA-256 hash.
// Each link works once, and making a new one cancels the older unused ones of the same kind.
import { createHash, randomBytes } from "node:crypto";
import { sql } from "./db";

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

// When this person last got a link of this kind (to stop "Forgot password" email floods)
export async function sentRecently(memberId: number, kind: TokenKind): Promise<boolean> {
  const rows = await sql`
    SELECT 1 FROM auth_tokens
    WHERE member_id = ${memberId} AND kind = ${kind} AND created_at > now() - interval '2 minutes'`;
  return rows.length > 0;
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
