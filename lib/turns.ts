// Database actions on turns: create next week's turn, close missed weeks.
import { sql } from "./db";
import { addDays, prettyDate, closesAfter } from "./dates";
import { planNext, type Member, type Payback } from "./rotation";
import { sendToEveryone } from "./push";

type TurnRef = { member_id: number; slot_member_id: number; week_start: string };
type PaybackRow = Payback & { id: number };

// Unused swap paybacks, oldest first
export async function openPaybacks(): Promise<PaybackRow[]> {
  return (await sql`
    SELECT p.id, p.member_id, p.slot_member_id FROM paybacks p
    JOIN members a ON a.id = p.member_id
    JOIN members b ON b.id = p.slot_member_id
    WHERE p.used_turn_id IS NULL AND a.active AND b.active
    ORDER BY p.created_at, p.id`) as PaybackRow[];
}

// After a week is finished (done, late or missed), create the next week's turn.
export async function createNextTurn(after: TurnRef) {
  const members = (await sql`
    SELECT id, name, position, penalty_weeks_owed, active FROM members`) as Member[];
  const cleaner = members.find((m) => m.id === after.member_id)!;
  const paybacks = await openPaybacks();
  const next = planNext(members, after, cleaner.penalty_weeks_owed, paybacks);
  const weekStart = addDays(after.week_start, 7);

  // Swap requests for weeks that are now finished can't happen anymore
  await sql`
    UPDATE swap_requests SET status = 'cancelled'
    WHERE status = 'pending' AND turn_id IN (SELECT id FROM turns WHERE status <> 'pending')`;

  const inserted = await sql`
    INSERT INTO turns (member_id, slot_member_id, week_start, kind, swapped)
    VALUES (${next.cleaner.id}, ${next.slot.id}, ${weekStart}, ${next.kind}, ${next.swapped})
    ON CONFLICT (week_start) DO NOTHING
    RETURNING id`;

  if (inserted.length > 0) {
    // One penalty week used up
    if (next.kind === "penalty") {
      await sql`UPDATE members SET penalty_weeks_owed = penalty_weeks_owed - 1 WHERE id = ${next.cleaner.id}`;
    }
    // Swap paid back
    if (next.paybackIndex !== null) {
      await sql`UPDATE paybacks SET used_turn_id = ${inserted[0].id} WHERE id = ${paybacks[next.paybackIndex].id}`;
    }
  }
  return { name: next.cleaner.name, kind: next.kind, week_start: weekStart };
}

type PendingRow = { id: number; member_id: number; slot_member_id: number; week_start: string; extended_until: string | null; name: string };

// Any pending turn still not done after its last chance → "missed", +2 penalty weeks, next turn created.
// Last chance = Tuesday without an extension (the admin can still extend on Tuesday),
// or the extended deadline.
// Safe to call often: on page load and from the daily job.
export async function closeOverdueTurns(today: string): Promise<string[]> {
  const missed: string[] = [];
  for (let i = 0; i < 10; i++) {
    const rows = (await sql`
      SELECT t.id, t.member_id, t.slot_member_id, t.week_start::text AS week_start,
             t.extended_until::text AS extended_until, m.name
      FROM turns t JOIN members m ON m.id = t.member_id
      WHERE t.status = 'pending'
      ORDER BY t.week_start
      LIMIT 1`) as PendingRow[];
    const turn = rows[0];
    if (!turn || today <= closesAfter(turn.week_start, turn.extended_until)) break;

    const updated = await sql`
      UPDATE turns SET status = 'missed' WHERE id = ${turn.id} AND status = 'pending' RETURNING id`;
    if (updated.length === 0) continue; // someone else closed it at the same moment

    await sql`UPDATE members SET penalty_weeks_owed = penalty_weeks_owed + 2 WHERE id = ${turn.member_id}`;
    const next = await createNextTurn(turn);
    missed.push(turn.name);

    await sendToEveryone({
      title: "❌ Cleaning missed",
      body: `${turn.name} missed the week of ${prettyDate(turn.week_start)}, so ${turn.name} cleans the next 2 weeks (starting ${prettyDate(next.week_start)}).`,
    });
  }
  return missed;
}
