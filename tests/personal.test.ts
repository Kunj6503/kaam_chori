// Tests for personal reminders. Run with: npm test
import { describe, it, expect } from "vitest";
import { personalReminders, swapMessages, weekStartOf, type LatestTurn } from "../lib/personal";
import { previewSchedule, type Member } from "../lib/rotation";

const house = (): Member[] => [
  { id: 1, name: "Trupti", position: 1, penalty_weeks_owed: 0, active: true },
  { id: 2, name: "Unnati", position: 2, penalty_weeks_owed: 0, active: true },
  { id: 3, name: "Kunj", position: 3, penalty_weeks_owed: 0, active: true },
  { id: 4, name: "Neel", position: 4, penalty_weeks_owed: 0, active: true },
];
// Trupti's week starts Fri Dec 4 2026
const truptiWeek: LatestTurn = { week_start: "2026-12-04", member_id: 1, kind: "regular", extended_until: null };
const run = (slot: "morning" | "evening", today: string, turn = truptiWeek, members = house()) => {
  const upcoming = previewSchedule(members, { member_id: turn.member_id, slot_member_id: turn.member_id }, [], turn.week_start, 12);
  return personalReminders(slot, today, members, turn, upcoming);
};
const to = <T extends { member_id: number }>(msgs: T[], id: number) => msgs.filter((m) => m.member_id === id);

describe("weekStartOf", () => {
  it("finds the Friday of the cleaning week", () => {
    expect(weekStartOf("2026-12-04")).toBe("2026-12-04"); // Fri
    expect(weekStartOf("2026-12-07")).toBe("2026-12-04"); // Mon
    expect(weekStartOf("2026-12-10")).toBe("2026-12-04"); // Thu
  });
});

describe("Friday morning", () => {
  const msgs = run("morning", "2026-12-04");

  it("everyone gets exactly one message", () => {
    expect(msgs.map((m) => m.member_id).sort()).toEqual([1, 2, 3, 4]);
  });

  it("the person on duty is told by name", () => {
    expect(to(msgs, 1)[0].title).toBe("🧽 Trupti, your cleaning week starts today");
  });

  it("the others hear when their next turn is", () => {
    expect(to(msgs, 2)[0].body).toBe("Your next turn is next week (Fri, Dec 11).");
    expect(to(msgs, 4)[0].body).toBe("Your next turn is Fri, Dec 25, in 3 weeks.");
  });

  it("mentions penalty weeks still owed", () => {
    const members = house().map((m) => (m.id === 3 ? { ...m, penalty_weeks_owed: 2 } : m));
    const kunj = to(run("morning", "2026-12-04", truptiWeek, members), 3)[0];
    expect(kunj.body).toContain("You still owe 2 penalty weeks.");
  });
});

describe("other days", () => {
  it("Saturday: only the person on duty, nobody else", () => {
    const msgs = run("morning", "2026-12-05");
    expect(msgs).toHaveLength(1);
    expect(msgs[0].title).toBe("Trupti, the house still needs cleaning");
  });

  it("once done, nothing on Saturday", () => {
    // Trupti finished Friday → the latest turn is Unnati's next week
    const unnati: LatestTurn = { week_start: "2026-12-11", member_id: 2, kind: "regular", extended_until: null };
    expect(run("morning", "2026-12-05", unnati)).toEqual([]);
  });

  it("Monday evening: 'you're up next' only once this week is done", () => {
    const unnati: LatestTurn = { week_start: "2026-12-11", member_id: 2, kind: "regular", extended_until: null };
    const msgs = run("evening", "2026-12-07", unnati);
    expect(msgs).toHaveLength(1);
    expect(msgs[0].title).toBe("🧹 Unnati, you're up next");
    expect(msgs[0].body).toContain("Fri, Dec 11");

    // Not done yet: Trupti gets "deadline tonight", Unnati gets nothing (her date could still change)
    const notDone = run("evening", "2026-12-07");
    expect(notDone.map((m) => m.title)).toEqual(["⏰ Trupti, deadline tonight"]);
  });
});

describe("swap messages", () => {
  it("each person hears their own new dates", () => {
    // Kunj (3) asked Trupti (1) to take his week of Dec 18; Kunj pays back by taking Trupti's next turn
    const members = house();
    const upcoming = previewSchedule(members, { member_id: 1, slot_member_id: 3 }, [{ member_id: 3, slot_member_id: 1 }], "2026-12-18", 8);
    const [kunj, trupti] = swapMessages(members[2], members[0], "2026-12-18", upcoming);
    expect(kunj.body).toBe("Trupti cleans the week of Fri, Dec 18 for you. Your next turn: Fri, Jan 1 (you take Trupti's turn).");
    expect(trupti.body).toBe("You're covering Kunj, week of Fri, Dec 18. Your next turn after that: Fri, Jan 29.");
  });
});
