"use client";
// Month calendar: only the next turn to be done (this week's, or the next one) has its
// Fri–Sun shaded. Every other week shows the person's initial on the Saturday, and a check
// marks the day someone actually cleaned. Tap a day to see who it belongs to.

import { useMemo, useState } from "react";
import { addDays, prettyDate } from "@/lib/dates";

export type CalendarWeek = {
  member_id: number;
  name: string;
  week_start: string; // the Friday
  state: "past" | "current" | "upcoming";
  status?: "done" | "late" | "missed" | "pending";
  done_day?: string | null;
  excused?: boolean;
};

// Soft, distinct colours, picked by member id so everyone keeps theirs
const COLORS = ["#2e7a64", "#c28a2c", "#7a5fd0", "#d0607a", "#2f8fc2", "#7d8b3a"];
export const colorFor = (memberId: number) => COLORS[memberId % COLORS.length];

const WEEKDAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

function monthStart(date: string) {
  return date.slice(0, 7) + "-01";
}
function shiftMonth(first: string, delta: number) {
  const d = new Date(first + "T00:00:00Z");
  d.setUTCMonth(d.getUTCMonth() + delta);
  return d.toISOString().slice(0, 10);
}
function monthTitle(first: string) {
  return new Date(first + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });
}

export default function Calendar({ weeks, today }: { weeks: CalendarWeek[]; today: string }) {
  const [month, setMonth] = useState(() => monthStart(today));
  const [picked, setPicked] = useState<string | null>(null);

  // weekOf: date → the week whose Fri/Sat/Sun it is (for tap details)
  // shaded: only the next turn to be done; initials: Saturday → week, for every other week
  const { weekOf, shaded, initials, cleaned } = useMemo(() => {
    const weekOf = new Map<string, CalendarWeek>();
    const shaded = new Map<string, CalendarWeek>();
    const initials = new Map<string, CalendarWeek>();
    const cleaned = new Map<string, CalendarWeek>();
    const focus = weeks.find((w) => w.state !== "past"); // weeks come oldest first
    for (const w of weeks) {
      for (let i = 0; i < 3; i++) weekOf.set(addDays(w.week_start, i), w);
      if (w === focus) for (let i = 0; i < 3; i++) shaded.set(addDays(w.week_start, i), w);
      else initials.set(addDays(w.week_start, 1), w);
      if (w.done_day) cleaned.set(w.done_day, w);
    }
    return { weekOf, shaded, initials, cleaned };
  }, [weeks]);

  // Grid: Sunday before the 1st, 6 rows
  const firstWeekday = new Date(month + "T00:00:00Z").getUTCDay();
  const gridStart = addDays(month, -firstWeekday);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(gridStart, i));
  const rows = cells.slice(35).every((d) => d.slice(0, 7) !== month.slice(0, 7)) ? cells.slice(0, 35) : cells;

  const people = useMemo(() => {
    const seen = new Map<number, string>();
    for (const w of weeks) if (!seen.has(w.member_id)) seen.set(w.member_id, w.name);
    return [...seen.entries()];
  }, [weeks]);

  function describe(date: string) {
    const done = cleaned.get(date);
    if (done) return `${done.name} cleaned on ${prettyDate(date)}${done.status === "late" ? " (late)" : ""}`;
    const w = weekOf.get(date);
    if (!w) return `${prettyDate(date)}: no cleaning scheduled`;
    if (w.state === "upcoming") return `${w.name}'s weekend, from ${prettyDate(w.week_start)}`;
    if (w.state === "current") return `${w.name} is on duty this weekend`;
    if (w.status === "missed") return `${w.name}'s weekend of ${prettyDate(w.week_start)}: ${w.excused ? "missed, excused" : "missed"}`;
    return `${w.name}'s weekend of ${prettyDate(w.week_start)}`;
  }

  return (
    <div className="calendar">
      <div className="cal-head">
        <button className="cal-nav" aria-label="Previous month" onClick={() => { setMonth(shiftMonth(month, -1)); setPicked(null); }}>‹</button>
        <span className="cal-title">{monthTitle(month)}</span>
        <button className="cal-nav" aria-label="Next month" onClick={() => { setMonth(shiftMonth(month, 1)); setPicked(null); }}>›</button>
      </div>
      <div className="cal-grid" role="grid">
        {WEEKDAYS.map((d) => (
          <span key={d} className="cal-weekday">{d}</span>
        ))}
        {rows.map((date, index) => {
          const w = shaded.get(date);
          const initialWeek = initials.get(date);
          const done = cleaned.get(date);
          const inMonth = date.slice(0, 7) === month.slice(0, 7);
          const color = w ? colorFor(w.member_id) : undefined;
          const style = w ? ({ "--c": color, "--a": 0.22 } as React.CSSProperties) : undefined;
          // Round the ends of each shaded stretch, including where a weekend wraps onto the next row
          const start = w && (date === w.week_start || index % 7 === 0);
          const end = w && (date === addDays(w.week_start, 2) || index % 7 === 6);
          const initialFor = (w && date === addDays(w.week_start, 1) ? w : null) ?? initialWeek ?? null;
          return (
            <button
              key={date}
              className={[
                "cal-day",
                inMonth ? "" : "outside",
                w ? "shade" : "",
                start ? "start" : "",
                end ? "end" : "",
                date === today ? "today" : "",
                picked === date ? "picked" : "",
              ].join(" ")}
              style={style}
              onClick={() => setPicked(picked === date ? null : date)}
              aria-label={describe(date)}
            >
              <span className="cal-num">{Number(date.slice(8))}</span>
              {done ? (
                <span className="cal-check" style={{ background: colorFor(done.member_id) }}>✓</span>
              ) : initialFor ? (
                <span
                  className="cal-initial"
                  style={{ color: initialFor.status === "missed" ? "var(--rose)" : colorFor(initialFor.member_id) }}
                >
                  {initialFor.name.slice(0, 1)}
                </span>
              ) : null}
            </button>
          );
        })}
      </div>
      <p className="cal-detail">
        {picked ? describe(picked) : "Shaded: the next cleaning weekend. Initials mark each person's weekend; ✓ marks the day it was done."}
      </p>
      <div className="cal-legend">
        {people.map(([id, name]) => (
          <span key={id} className="cal-person">
            <i style={{ background: colorFor(id) }} />
            {name}
          </span>
        ))}
      </div>
    </div>
  );
}
