// Applying a swap: `to` cleans this week, `from` owes `to` their next turn (a payback).
import { sql } from "./db";
import { prettyDate } from "./dates";
import { sendToMembers } from "./push";
import { openPaybacks } from "./turns";
import { previewSchedule, type Member } from "./rotation";
import { swapMessages } from "./personal";

// A week can be swapped (asked, accepted or swapped now) until its Monday, not after
export const SWAP_PHASES = ["upcoming", "open", "last-day"];

export async function applySwap(turnId: number, fromId: number, toId: number): Promise<boolean> {
  const moved = await sql`
    UPDATE turns SET member_id = ${toId}, swapped = true
    WHERE id = ${turnId} AND status = 'pending' AND member_id = ${fromId}
    RETURNING week_start::text AS week_start, slot_member_id`;
  if (moved.length === 0) return false; // the week changed in the meantime

  const payback = await sql`
    INSERT INTO paybacks (member_id, slot_member_id) VALUES (${fromId}, ${toId}) RETURNING id`;
  await sql`UPDATE turns SET swap_payback_id = ${payback[0].id} WHERE id = ${turnId}`; // so it can be undone
  await sql`UPDATE swap_requests SET status = 'cancelled' WHERE turn_id = ${turnId} AND status = 'pending'`;

  const weekStart = moved[0].week_start as string;
  const members = (await sql`
    SELECT id, name, position, penalty_weeks_owed, active FROM members ORDER BY position`) as Member[];
  const from = members.find((m) => m.id === fromId)!;
  const to = members.find((m) => m.id === toId)!;

  // The two people involved: their own message with their new dates
  const upcoming = previewSchedule(
    members,
    { member_id: toId, slot_member_id: moved[0].slot_member_id as number },
    await openPaybacks(),
    weekStart,
    12
  );
  for (const m of swapMessages(from, to, weekStart, upcoming)) {
    await sendToMembers([m.member_id], { title: m.title, body: m.body });
  }

  // Everyone else: the general news
  const others = members.filter((m) => m.active && m.id !== fromId && m.id !== toId).map((m) => m.id);
  await sendToMembers(others, {
    title: "🔁 Cleaning swap",
    body: `${to.name} cleans the week of ${prettyDate(weekStart)}. ${from.name} takes ${to.name}'s next turn.`,
  });
  return true;
}
