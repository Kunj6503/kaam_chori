// Make an invite link from the command line, without the app or email. Used to set up the admin's
// own account the first time, or to recover it if the admin's email stops working.
//
// Run with:  npm run invite -- Kunj you@example.com
// It saves the email for that housemate and prints a one-time link (valid 7 days) to open on your phone.
import { createHash, randomBytes } from "node:crypto";
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

const [name, rawEmail] = process.argv.slice(2);
const email = String(rawEmail ?? "").trim().toLowerCase();
if (!name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
  console.log("Usage: npm run invite -- <Name> <email>");
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to .env.local first.");
  process.exit(1);
}
const sql = neon(process.env.DATABASE_URL);

const rows = await sql`SELECT id, name FROM members WHERE lower(name) = lower(${name}) AND active`;
if (!rows[0]) {
  console.error(`No housemate called ${name}.`);
  process.exit(1);
}
const member = rows[0];
const taken = await sql`SELECT name FROM members WHERE email = ${email} AND id <> ${member.id}`;
if (taken[0]) {
  console.error(`That email is already used by ${taken[0].name}.`);
  process.exit(1);
}

// Saving a new password through this link logs the old one out everywhere
await sql`UPDATE members SET email = ${email} WHERE id = ${member.id}`;
const token = randomBytes(32).toString("base64url");
const hash = createHash("sha256").update(token).digest("hex");
await sql`UPDATE auth_tokens SET used_at = now() WHERE member_id = ${member.id} AND kind = 'invite' AND used_at IS NULL`;
await sql`
  INSERT INTO auth_tokens (member_id, kind, token_hash, expires_at)
  VALUES (${member.id}, 'invite', ${hash}, now() + interval '7 days')`;

const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/$/, "");
console.log(`Invite for ${member.name} <${email}> (works once, 7 days):`);
console.log(`${base}/set-password?token=${token}`);
