// The rotation rules, as plain functions (no database here, so they're easy to test).
import { addDays, deadlineFor } from "./dates";

export type Member = {
  id: number;
  name: string;
  position: number;
  penalty_weeks_owed: number;
  active: boolean; // false = moved out; skipped by the rotation
};

export type TurnStatus = "pending" | "done" | "late" | "missed";

export type Phase =
  | "upcoming" // the week hasn't started yet (before Friday)
  | "open" //     Fri, Sat or Sun
  | "last-day" // Monday (no extension)
  | "extended" // Monday up to the extended deadline, if the admin extended it
  | "overdue" //  deadline passed, not done (the daily job will mark it missed)
  | "done"
  | "late"
  | "missed";

// Where is this turn right now?
export function getPhase(
  turn: { week_start: string; status: TurnStatus; extended_until: string | null },
  today: string
): Phase {
  if (turn.status !== "pending") return turn.status; // done, late or missed
  if (today < turn.week_start) return "upcoming";
  if (today <= addDays(turn.week_start, 2)) return "open";
  if (today <= deadlineFor(turn.week_start, turn.extended_until)) {
    return turn.extended_until ? "extended" : "last-day";
  }
  return "overdue";
}

export type Payback = { member_id: number; slot_member_id: number };

type LastTurn = { member_id: number; slot_member_id: number };

export type PlannedTurn = {
  cleaner: Member; // who actually cleans
  slot: Member; //    whose place in the rotation this week is
  kind: "regular" | "penalty";
  swapped: boolean; // true when cleaner is paying back a swap
  paybackIndex: number | null; // which payback was used (to mark it used)
};

// Who cleans the week after this one?
// 1. The cleaner still owes penalty weeks → same cleaner, rotation doesn't move.
// 2. Otherwise the rotation moves to the next active slot (moved-out people are skipped). If someone owes that slot a swap
//    payback (oldest first), they clean it. Otherwise the slot owner cleans.
export function planNext(
  members: Member[],
  last: LastTurn,
  cleanerOwed: number,
  paybacks: Payback[]
): PlannedTurn {
  const active = members.filter((m) => m.active).sort((a, b) => a.position - b.position);
  const byId = (id: number) => members.find((m) => m.id === id)!;
  const cleaner = byId(last.member_id);

  if (cleanerOwed > 0 && cleaner.active) {
    return { cleaner, slot: byId(last.slot_member_id), kind: "penalty", swapped: false, paybackIndex: null };
  }

  // Next active person after the last slot's position (wraps around to the first)
  const lastSlot = byId(last.slot_member_id);
  const slot = active.find((m) => m.position > lastSlot.position) ?? active[0];
  const paybackIndex = paybacks.findIndex((p) => p.slot_member_id === slot.id);
  if (paybackIndex >= 0) {
    return { cleaner: byId(paybacks[paybackIndex].member_id), slot, kind: "regular", swapped: true, paybackIndex };
  }
  return { cleaner: slot, slot, kind: "regular", swapped: false, paybackIndex: null };
}

// The next few weeks, assuming everyone cleans on time.
// `paybacks` must be oldest first.
export function previewSchedule(
  members: Member[],
  last: LastTurn,
  paybacks: Payback[],
  lastWeekStart: string,
  count: number
) {
  const owed = new Map(members.map((m) => [m.id, m.penalty_weeks_owed]));
  const remaining = [...paybacks];
  const weeks = [];
  let current = last;
  let weekStart = lastWeekStart;
  for (let i = 0; i < count; i++) {
    const next = planNext(members, current, owed.get(current.member_id) ?? 0, remaining);
    if (next.kind === "penalty") owed.set(next.cleaner.id, (owed.get(next.cleaner.id) ?? 1) - 1);
    if (next.paybackIndex !== null) remaining.splice(next.paybackIndex, 1);
    weekStart = addDays(weekStart, 7);
    weeks.push({
      week_start: weekStart,
      member_id: next.cleaner.id,
      name: next.cleaner.name,
      kind: next.kind,
      swapped: next.swapped,
      slot_name: next.slot.name,
    });
    current = { member_id: next.cleaner.id, slot_member_id: next.slot.id };
  }
  return weeks;
}
