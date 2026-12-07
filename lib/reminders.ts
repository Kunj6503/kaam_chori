// The daily reminder jobs. Vercel calls /api/cron/morning and /api/cron/evening once a day.
// Who gets which personal message is decided in lib/personal.ts; this file loads the data and sends.
import { sql } from "./db";
import { daysBetween, prettyDate } from "./dates";
import { closeOverdueTurns, openPaybacks } from "./turns";
import { previewSchedule, type Member } from "./rotation";
import { personalReminders, type Slot } from "./personal";
import { sendToMembers, sendToAdmins } from "./push";

type CurrentRow = {
  id: number;
  member_id: number;
  slot_member_id: number;
  name: string;
  week_start: string;
  kind: "regular" | "penalty";
  status: string;
  extended_until: string | null;
};

export async function runReminders(slot: Slot, today: string) {
  const missed = slot === "morning" ? await closeOverdueTurns(today) : [];

  const rows = (await sql`
    SELECT t.id, t.member_id, t.slot_member_id, m.name, t.week_start::text AS week_start, t.kind, t.status,
           t.extended_until::text AS extended_until
    FROM turns t JOIN members m ON m.id = t.member_id
    ORDER BY t.week_start DESC LIMIT 1`) as CurrentRow[];
  const turn = rows[0];
  const sentMessages: string[] = [];
  if (!turn || turn.status !== "pending") return { slot, today, missed, sent: sentMessages };

  const members = (await sql`
    SELECT id, name, position, penalty_weeks_owed, active FROM members ORDER BY position`) as Member[];
  const upcoming = previewSchedule(members, turn, await openPaybacks(), turn.week_start, 12);

  const messages = personalReminders(slot, today, members.filter((m) => m.active), turn, upcoming);
  for (const m of messages) {
    await sendToMembers([m.member_id], { title: m.title, body: m.body });
    sentMessages.push(`${members.find((x) => x.id === m.member_id)?.name}: ${m.title}`);
  }

  // Tuesday morning, not done and not extended: ask the admin to decide
  if (slot === "morning" && daysBetween(turn.week_start, today) === 4 && !turn.extended_until) {
    await sendToAdmins({
      title: `${turn.name} didn't finish by Monday`,
      body: `Open the app to extend to today (Tue), or it's marked missed tomorrow. Week of ${prettyDate(turn.week_start)}.`,
    });
    sentMessages.push("admin: extension request");
  }

  return { slot, today, missed, sent: sentMessages };
}
