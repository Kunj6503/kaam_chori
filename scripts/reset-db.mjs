// Wipes all test data and starts fresh: Trupti, Unnati, Kunj, Neel in that order,
// Trupti on duty this week, no accounts (run `npm run invite -- Kunj you@email` to set up the admin again).
// Deletes: every cleaning week, swap, payback, board post and reply, reminder subscription, update,
// and any housemate added during testing. This can't be undone.
//
// Run with:  npm run db:reset -- --yes
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

if (!process.argv.includes("--yes")) {
  console.log("This deletes ALL cleaning history, swaps, board posts, reminders, accounts and test housemates.");
  console.log("It can't be undone. To go ahead, run:  npm run db:reset -- --yes");
  process.exit(0);
}
if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to .env.local first.");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);
const HOUSEMATES = [
  { name: "Trupti", position: 1, isAdmin: false },
  { name: "Unnati", position: 2, isAdmin: false },
  { name: "Kunj", position: 3, isAdmin: true },
  { name: "Neel", position: 4, isAdmin: false },
];

// The Friday that starts this week's cleaning, in Toronto time
function thisFriday() {
  const today = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Toronto", year: "numeric", month: "2-digit", day: "2-digit",
  }).format(new Date());
  const d = new Date(today + "T00:00:00Z");
  const back = (d.getUTCDay() + 2) % 7; // days since Friday
  d.setUTCDate(d.getUTCDate() - back);
  return d.toISOString().slice(0, 10);
}

// Order matters: remove things that point at other rows first
await sql`UPDATE turns SET swap_payback_id = NULL`;
await sql`DELETE FROM note_replies`;
await sql`DELETE FROM notes`;
await sql`DELETE FROM swap_requests`;
await sql`DELETE FROM push_subscriptions`;
await sql`DELETE FROM activity`;
await sql`DELETE FROM paybacks`;
await sql`DELETE FROM auth_tokens`;
await sql`DELETE FROM turns`;
console.log("Cleaning weeks, swaps, board posts and reminders deleted.");

const names = HOUSEMATES.map((h) => h.name);
const removed = await sql`DELETE FROM members WHERE name <> ALL(${names}) RETURNING name`;
if (removed.length) console.log("Test housemates removed:", removed.map((r) => r.name).join(", "));

for (const h of HOUSEMATES) {
  await sql`
    INSERT INTO members (name, position, is_admin) VALUES (${h.name}, ${h.position}, ${h.isAdmin})
    ON CONFLICT (name) DO NOTHING`;
  await sql`
    UPDATE members SET position = ${h.position}, is_admin = ${h.isAdmin}, active = true,
      penalty_weeks_owed = 0, pin_hash = NULL, pin_encrypted = NULL, email = NULL, password_hash = NULL,
      session_version = session_version + 1, failed_logins = 0, locked_until = NULL,
      pin_reset_requested_at = NULL, last_seen_activity_id = 0,
      avatar = NULL, avatar_version = avatar_version + 1
    WHERE name = ${h.name}`;
}
console.log("Housemates reset: Trupti, Unnati, Kunj (admin), Neel. Everyone is logged out and has no account.");
console.log("Set up the admin with:  npm run invite -- Kunj you@example.com");

const friday = thisFriday();
await sql`
  INSERT INTO turns (member_id, slot_member_id, week_start)
  SELECT id, id, ${friday} FROM members WHERE name = 'Trupti'`;
console.log(`Fresh start: Trupti is on duty for the week of ${friday}.`);
