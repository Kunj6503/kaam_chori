// Tests for the scheduling rules. Run with: npm test
import { describe, it, expect } from "vitest";
import { planNext, previewSchedule, getPhase, type Member } from "../lib/rotation";
import { addDays, daysBetween, deadlineFor, closesAfter, todayInHouse } from "../lib/dates";
import { checklistFor } from "../lib/checklist";

const house = (): Member[] => [
  { id: 1, name: "Trupti", position: 1, penalty_weeks_owed: 0, active: true },
  { id: 2, name: "Unnati", position: 2, penalty_weeks_owed: 0, active: true },
  { id: 3, name: "Kunj", position: 3, penalty_weeks_owed: 0, active: true },
  { id: 4, name: "Neel", position: 4, penalty_weeks_owed: 0, active: true },
];
const names = (weeks: { name: string }[]) => weeks.map((w) => w.name);

describe("rotation order", () => {
  it("goes Trupti → Unnati → Kunj → Neel → Trupti", () => {
    const weeks = previewSchedule(house(), { member_id: 1, slot_member_id: 1 }, [], "2026-12-04", 5);
    expect(names(weeks)).toEqual(["Unnati", "Kunj", "Neel", "Trupti", "Unnati"]);
    expect(weeks[0].week_start).toBe("2026-12-11");
  });

  it("skips someone who moved out", () => {
    const members = house().map((m) => (m.name === "Kunj" ? { ...m, active: false } : m));
    const weeks = previewSchedule(members, { member_id: 2, slot_member_id: 2 }, [], "2026-12-11", 3);
    expect(names(weeks)).toEqual(["Neel", "Trupti", "Unnati"]);
  });

  it("puts the next person after a removed slot", () => {
    const members = house().map((m) => (m.name === "Unnati" ? { ...m, active: false } : m));
    expect(planNext(members, { member_id: 2, slot_member_id: 2 }, 0, []).cleaner.name).toBe("Kunj");
  });
});

describe("penalties", () => {
  it("a missed week means the same person cleans the next 2 weeks, then everyone shifts back", () => {
    // Trupti missed: owes 2. The first penalty week has been created (owes 1 left).
    const members = house().map((m) => (m.id === 1 ? { ...m, penalty_weeks_owed: 1 } : m));
    const first = planNext(members, { member_id: 1, slot_member_id: 1 }, 2, []);
    expect(first.kind).toBe("penalty");
    expect(first.cleaner.name).toBe("Trupti");
    const weeks = previewSchedule(members, { member_id: 1, slot_member_id: 1 }, [], "2026-12-11", 3);
    expect(weeks.map((w) => `${w.name}:${w.kind}`)).toEqual(["Trupti:penalty", "Unnati:regular", "Kunj:regular"]);
  });
});

describe("swaps keep turns equal", () => {
  it("whoever gave their week away takes the other person's next turn", () => {
    // Unnati cleaned Trupti's week; Trupti owes Unnati's next slot
    const weeks = previewSchedule(
      house(),
      { member_id: 2, slot_member_id: 1 },
      [{ member_id: 1, slot_member_id: 2 }],
      "2026-12-04",
      4
    );
    expect(names(weeks)).toEqual(["Trupti", "Kunj", "Neel", "Trupti"]);
    expect(weeks[0].swapped).toBe(true);
  });
});

describe("phases and deadlines", () => {
  const turn = { week_start: "2026-12-04", status: "pending" as const, extended_until: null };
  it("follows Fri–Sun open, Monday last day, Tuesday overdue", () => {
    expect(getPhase(turn, "2026-12-03")).toBe("upcoming");
    expect(getPhase(turn, "2026-12-04")).toBe("open");
    expect(getPhase(turn, "2026-12-06")).toBe("open");
    expect(getPhase(turn, "2026-12-07")).toBe("last-day");
    expect(getPhase(turn, "2026-12-08")).toBe("overdue");
  });
  it("respects an extension to Thursday", () => {
    const ext = { ...turn, extended_until: "2026-12-10" };
    expect(getPhase(ext, "2026-12-09")).toBe("extended");
    expect(getPhase(ext, "2026-12-11")).toBe("overdue");
    expect(deadlineFor(ext.week_start, ext.extended_until)).toBe("2026-12-10");
  });
  it("only marks a week missed after Tuesday (or after the extension)", () => {
    expect(closesAfter("2026-12-04", null)).toBe("2026-12-08");
    expect(closesAfter("2026-12-04", "2026-12-10")).toBe("2026-12-10");
  });
});

describe("dates", () => {
  it("does day maths across months and years", () => {
    expect(addDays("2026-12-28", 7)).toBe("2027-01-04");
    expect(daysBetween("2026-12-04", "2026-12-07")).toBe(3);
  });
  it("uses Toronto time: 10 pm Friday in Ontario is still Friday", () => {
    expect(todayInHouse(new Date("2026-12-05T03:00:00Z"))).toBe("2026-12-04");
  });
});

describe("checklist", () => {
  it("shows the toilet task only on Unnati's and Trupti's weeks", () => {
    expect(checklistFor("Trupti").map((i) => i.id)).toContain("toilet-garbage");
    expect(checklistFor("Kunj").map((i) => i.id)).not.toContain("toilet-garbage");
    expect(checklistFor("Kunj")).toHaveLength(5);
    expect(checklistFor("Neel").map((i) => i.id)).toContain("bathroom");
  });
});

import { pickRoast } from "../lib/roasts";
describe("roasts", () => {
  it("stay the same all day, change with 🔄, and use the right name", () => {
    const a = pickRoast({ mine: false, phase: "open", name: "Trupti", today: "2026-12-05", shuffle: 0 });
    expect(pickRoast({ mine: false, phase: "open", name: "Trupti", today: "2026-12-05", shuffle: 0 })).toBe(a);
    expect(pickRoast({ mine: false, phase: "open", name: "Trupti", today: "2026-12-05", shuffle: 1 })).not.toBe(a);
    expect(a).toContain("Trupti");
  });
});
