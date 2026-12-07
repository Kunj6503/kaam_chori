// Personal reminders: who gets which message on a cron run. Plain function (no database), so it's easy to test.
// Rule: at most ONE personal message per person per run, so nobody gets spammed.
import { addDays, daysBetween, deadlineFor, prettyDate } from "./dates";

export type Slot = "morning" | "evening";
export type ScheduleWeek = { week_start: string; member_id: number; kind: "regular" | "penalty" };
export type LatestTurn = ScheduleWeek & { extended_until: string | null };
export type PersonInfo = { id: number; name: string; penalty_weeks_owed: number };
export type PersonalMessage = { member_id: number; title: string; body: string };

// The Friday that starts the cleaning week `date` belongs to (Fri → itself, Mon → 3 days back)
export function weekStartOf(date: string): string {
  const weekday = new Date(date + "T00:00:00Z").getUTCDay(); // 0 = Sun … 5 = Fri
  return addDays(date, -((weekday - 5 + 7) % 7));
}

const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;
const penaltyNote = (owed: number) => (owed > 0 ? ` You still owe ${plural(owed, "penalty week")} after this.` : "");

/**
 * @param turn      the latest turn in the database (pending). Its week may not have started yet,
 *                  when last week was finished early.
 * @param upcoming  the weeks after `turn`, from previewSchedule (assumes everyone cleans on time)
 * @param people    active housemates
 */
export function personalReminders(
  slot: Slot,
  today: string,
  people: PersonInfo[],
  turn: LatestTurn,
  upcoming: ScheduleWeek[]
): PersonalMessage[] {
  const out = new Map<number, PersonalMessage>();
  const add = (memberId: number, title: string, body: string) => {
    if (!out.has(memberId)) out.set(memberId, { member_id: memberId, title, body });
  };
  const person = (id: number) => people.find((p) => p.id === id);
  const onDuty = person(turn.member_id);

  // 1. The person on duty (same timings as before, now with their name)
  // day: -1 = Thursday before, 0 = Fri, 1 = Sat, 2 = Sun, 3 = Mon, 4 = Tue …
  const day = daysBetween(turn.week_start, today);
  const deadline = deadlineFor(turn.week_start, turn.extended_until);
  const isDeadlineDay = today === deadline;
  if (onDuty) {
    const n = onDuty.name;
    const id = onDuty.id;
    const penalty = turn.kind === "penalty" ? " This is a penalty week." : "";
    if (slot === "evening") {
      if (day === -1) add(id, `🧹 ${n}, your cleaning week starts tomorrow`, `Clean any time Fri–Sun. Deadline is ${prettyDate(deadline)}.${penalty}`);
      if (day >= 3 && isDeadlineDay) add(id, `⏰ ${n}, deadline tonight`, "Cleaning is due today. Tap Done once it's finished.");
    } else {
      if (day === 0) add(id, `🧽 ${n}, your cleaning week starts today`, `Clean any time Fri–Sun. Deadline is ${prettyDate(deadline)}.${penalty}${penaltyNote(onDuty.penalty_weeks_owed)}`);
      if (day === 1 || day === 2) add(id, `${n}, the house still needs cleaning`, `Not done yet. Deadline is ${prettyDate(deadline)}.`);
      if (day >= 3 && isDeadlineDay) add(id, `⏰ ${n}, last day to clean!`, "Deadline is tonight.");
      if (day >= 3 && turn.extended_until && !isDeadlineDay && today < deadline) {
        add(id, `${n}, cleaning is extended`, `The admin extended it until ${prettyDate(deadline)}. It will show as late.`);
      }
      if (day === 4 && !turn.extended_until) {
        add(id, `${n}, Monday deadline missed`, "Ask the admin to extend to today, or it's marked missed tomorrow (2 penalty weeks).");
      }
    }
  }

  const thisWeek = weekStartOf(today);
  const weeks = [turn, ...upcoming];

  // 2. "You're next": Monday evening, to whoever cleans from this Friday. Only once next week's turn
  //    really exists (this week is done), so the date can't change any more.
  if (slot === "evening" && day < 0 && daysBetween(today, turn.week_start) === 4) {
    const next = person(turn.member_id);
    if (next) {
      const what = turn.kind === "penalty" ? "your penalty week starts" : "your cleaning week starts";
      add(next.id, `🧹 ${next.name}, you're up next`, `This week is done, so ${what} ${prettyDate(turn.week_start)}. Deadline ${prettyDate(deadlineFor(turn.week_start, null))}.`);
    }
  }

  // 3. Friday morning: everyone NOT cleaning this week hears when their next turn is
  if (slot === "morning" && today === thisWeek) {
    for (const p of people) {
      const cleaningNow = weeks.some((w) => w.week_start === thisWeek && w.member_id === p.id);
      if (cleaningNow) continue; // they got the "starts today" message
      const nextTurn = weeks.find((w) => w.week_start > thisWeek && w.member_id === p.id);
      const owes = penaltyNote(p.penalty_weeks_owed).replace(" after this", "");
      if (!nextTurn) {
        add(p.id, `🎉 ${p.name}, you're free this weekend`, `Your next turn is more than ${upcoming.length} weeks away.${owes}`);
        continue;
      }
      const weeksAway = daysBetween(thisWeek, nextTurn.week_start) / 7;
      const when = weeksAway === 1 ? `next week (${prettyDate(nextTurn.week_start)})` : `${prettyDate(nextTurn.week_start)}, in ${weeksAway} weeks`;
      add(p.id, `🎉 ${p.name}, you're free this weekend`, `Your next turn is ${when}.${owes}`);
    }
  }

  return [...out.values()];
}

// After a swap: a personal line for each of the two people
export function swapMessages(
  from: PersonInfo,
  to: PersonInfo,
  weekStart: string,
  upcoming: ScheduleWeek[]
): PersonalMessage[] {
  const nextOf = (id: number) => upcoming.find((w) => w.member_id === id)?.week_start;
  const fromNext = nextOf(from.id);
  const toNext = nextOf(to.id);
  return [
    {
      member_id: from.id,
      title: `🔁 ${from.name}, you're off this week`,
      body: `${to.name} cleans the week of ${prettyDate(weekStart)} for you.` +
        (fromNext ? ` Your next turn: ${prettyDate(fromNext)} (you take ${to.name}'s turn).` : ""),
    },
    {
      member_id: to.id,
      title: `🔁 ${to.name}, you're cleaning this week`,
      body: `You're covering ${from.name}, week of ${prettyDate(weekStart)}.` +
        (toNext ? ` Your next turn after that: ${prettyDate(toNext)}.` : ""),
    },
  ];
}
