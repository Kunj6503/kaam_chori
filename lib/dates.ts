// Date helpers. Every date in this app is a plain string like "2026-12-04",
// always in the house's time zone (Toronto), so "today" means today in Ontario.
export const HOUSE_TIME_ZONE = "America/Toronto";

// Today's date in Toronto, e.g. "2026-12-04"
export function todayInHouse(now: Date = new Date()): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: HOUSE_TIME_ZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

// addDays("2026-12-04", 3) → "2026-12-07"
export function addDays(date: string, days: number): string {
  const d = new Date(date + "T00:00:00Z");
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

// Last day to clean: Monday normally, or the day the admin extended it to
export function deadlineFor(weekStart: string, extendedUntil: string | null): string {
  return extendedUntil ?? addDays(weekStart, 3);
}

// Latest day the admin can extend to: Thursday, the day before the next week starts
export function latestExtension(weekStart: string): string {
  return addDays(weekStart, 6);
}

// A week not done is marked missed the day after this. Without an extension that's
// Tuesday (so the admin still has Tuesday to extend); with one, the extended deadline.
export function closesAfter(weekStart: string, extendedUntil: string | null): string {
  const deadline = deadlineFor(weekStart, extendedUntil);
  const tuesday = addDays(weekStart, 4);
  return deadline > tuesday ? deadline : tuesday;
}

// "2026-12-04" → "Fri, Dec 4"
export function prettyDate(date: string): string {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

// daysBetween("2026-12-04", "2026-12-07") → 3   (negative if `to` is before `from`)
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(to + "T00:00:00Z") - Date.parse(from + "T00:00:00Z")) / 86_400_000);
}
