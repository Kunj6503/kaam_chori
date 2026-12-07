// Creates the tables and adds the 4 housemates + this week's turn.
// Run once with: npm run db:setup   (running it again is safe)
import { readFileSync } from "node:fs";
import { neon } from "@neondatabase/serverless";
import dotenv from "dotenv";

dotenv.config({ path: ".env.local" });

if (!process.env.DATABASE_URL) {
  console.error("DATABASE_URL is missing. Add it to .env.local first.");
  process.exit(1);
}

const sql = neon(process.env.DATABASE_URL);

// 1. Create the tables (one statement at a time)
const schema = readFileSync("db/schema.sql", "utf8");
const statements = schema
  .split(";")
  .map((s) => s.trim())
  .filter((s) => s.replace(/--.*$/gm, "").trim() !== "");
for (const statement of statements) {
  await sql.query(statement);
}
console.log("Tables ready.");

// 2. Add the housemates, in rotation order (skipped if already there)
const housemates = [
  { name: "Trupti", position: 1, isAdmin: false },
  { name: "Unnati", position: 2, isAdmin: false },
  { name: "Kunj", position: 3, isAdmin: true },
  { name: "Neel", position: 4, isAdmin: false },
];
for (const h of housemates) {
  await sql`
    INSERT INTO members (name, position, is_admin)
    VALUES (${h.name}, ${h.position}, ${h.isAdmin})
    ON CONFLICT (name) DO NOTHING`;
}
console.log("Housemates ready.");

// 3. First turn: Trupti, week starting Friday 4 Dec 2026 (only if there are no turns yet)
const existing = await sql`SELECT COUNT(*)::int AS count FROM turns`;
if (existing[0].count === 0) {
  await sql`
    INSERT INTO turns (member_id, slot_member_id, week_start)
    SELECT id, id, '2026-12-04' FROM members WHERE name = 'Trupti'`;
  console.log("First turn added: Trupti, week of Fri 4 Dec 2026.");
} else {
  console.log("Turns already exist, first turn not added again.");
}
