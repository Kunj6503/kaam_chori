"use client";
// The cleaning calendar, in two views (the phone remembers which one you picked):
//  • Month: only the next turn to be done has its Fri–Sun shaded. Every other week shows the
//    person's initial on the Saturday, and a check marks the day someone actually cleaned.
//  • Stack: one row per turn, in order, with dates and tags (this week, done, penalty, covering…).
// ⤢ opens it full screen: bigger days, every week we know about, same two views.

import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { addDays, daysBetween, prettyDate } from "@/lib/dates";
import Avatar from "./Avatar";

export type CalendarWeek = {
  member_id: number;
  name: string;
  week_start: string; // the Friday
  state: "past" | "current" | "upcoming";
  status?: "done" | "late" | "missed" | "pending";
  done_day?: string | null;
  excused?: boolean;
  kind?: "regular" | "penalty";
  swapped?: boolean; //    someone is covering another person's turn
  slot_name?: string; //   whose turn it originally was
  deadline?: string; //    the current week's last day (Monday, or the extended day)
};

type View = "month" | "stack";
const VIEW_KEY = "calendar-view";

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

function MonthView({ weeks, today, big }: { weeks: CalendarWeek[]; today: string; big?: boolean }) {
  const [month, setMonth] = useState(() => monthStart(today));
  const [picked, setPicked] = useState<string | null>(null);

  // weekOf: date → the week that day belongs to, Friday to Monday (for tap details)
  // shaded: only the next turn to be done; initials: Saturday → week, for every other week
  const { weekOf, shaded, initials, cleaned } = useMemo(() => {
    const weekOf = new Map<string, CalendarWeek>();
    const shaded = new Map<string, CalendarWeek>();
    const initials = new Map<string, CalendarWeek>();
    const cleaned = new Map<string, CalendarWeek>();
    const focus = weeks.find((w) => w.state !== "past"); // weeks come oldest first
    for (const w of weeks) {
      // Every day of the turn, Friday to Monday (or to the extended day)
      const end = w.deadline ?? addDays(w.week_start, 3);
      for (let d = w.week_start; d <= end; d = addDays(d, 1)) weekOf.set(d, w);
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
    // Monday (or the extended day): the last day to clean
    if (w.state !== "past" && date === (w.deadline ?? addDays(w.week_start, 3))) {
      return `${prettyDate(date)}: last day for ${w.name} to clean`;
    }
    if (w.state === "upcoming") return `${w.name}'s weekend, from ${prettyDate(w.week_start)}`;
    if (w.state === "current") return `${w.name} is on duty this weekend`;
    if (w.status === "missed") return `${w.name}'s weekend of ${prettyDate(w.week_start)}: ${w.excused ? "missed, excused" : "missed"}`;
    return `${w.name}'s weekend of ${prettyDate(w.week_start)}`;
  }

  return (
    <div className={`calendar${big ? " big" : ""}`}>
      <div className="cal-head">
        <button className="cal-nav" aria-label="Previous month" onClick={() => { setMonth(shiftMonth(month, -1)); setPicked(null); }}>‹</button>
        <span className="cal-title">{monthTitle(month)}</span>
        <button className="cal-nav" aria-label="Next month" onClick={() => { setMonth(shiftMonth(month, 1)); setPicked(null); }}>›</button>
      </div>
      <div className="cal-grid">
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

// "Fri, Dec 11 – Mon, Dec 14" (or to the extended day)
function dateRange(w: CalendarWeek) {
  const end = w.deadline ?? addDays(w.week_start, 3);
  return `${prettyDate(w.week_start)} – ${prettyDate(end)}`;
}

// isNext: the first upcoming turn (only that one is called "Next")
function tagsFor(w: CalendarWeek, today: string, isNext: boolean): { text: string; tone: "" | "good" | "warn" | "bad" | "accent" }[] {
  const tags: { text: string; tone: "" | "good" | "warn" | "bad" | "accent" }[] = [];
  if (w.state === "current") tags.push({ text: "This week", tone: "accent" });
  if (w.state === "past") {
    if (w.status === "done") tags.push({ text: w.done_day ? `Done ✓ ${prettyDate(w.done_day).split(",")[0]}` : "Done ✓", tone: "good" });
    if (w.status === "late") tags.push({ text: "Late", tone: "warn" });
    if (w.status === "missed") tags.push({ text: w.excused ? "Missed, excused" : "Missed", tone: "bad" });
  }
  if (w.state === "upcoming") {
    const weeks = Math.max(2, Math.ceil(daysBetween(today, w.week_start) / 7));
    tags.push({ text: isNext ? "Next" : `In ${weeks} weeks`, tone: "" });
  }
  if (w.kind === "penalty") tags.push({ text: "Penalty", tone: "warn" });
  if (w.swapped && w.slot_name && w.slot_name !== w.name) tags.push({ text: `Covering ${w.slot_name}`, tone: "" });
  return tags;
}

const monthOf = (date: string) =>
  new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { month: "long", year: "numeric", timeZone: "UTC" });

// One row per turn, oldest at the top, grouped by month
function StackView({ weeks, today, meId, all, onShowAll }: {
  weeks: CalendarWeek[]; today: string; meId?: number; all?: boolean; onShowAll?: () => void;
}) {
  const sorted = useMemo(() => [...weeks].sort((a, b) => a.week_start.localeCompare(b.week_start)), [weeks]);
  const focus = sorted.findIndex((w) => w.state !== "past");
  const nextUp = sorted.find((w) => w.state === "upcoming");
  // In the card: the next 5 turns. Full screen: everything (past weeks first, faded).
  const shown = all ? sorted : sorted.slice(Math.max(0, focus), Math.max(0, focus) + 5);

  // Full screen: start scrolled to this week, not to the oldest past week
  useEffect(() => {
    if (all) document.querySelector(".stack-row.current, .stack-row.upcoming")?.scrollIntoView({ block: "center" });
  }, [all]);

  return (
    <div className={`stack${all ? " all" : ""}`}>
      {shown.length === 0 && <p className="cal-detail">No turns to show yet.</p>}
      {shown.map((w, i) => {
        // A month heading above the first turn of each month
        const month = monthOf(w.week_start);
        const header = i === 0 || monthOf(shown[i - 1].week_start) !== month ? month : null;
        return (
          <div key={w.week_start}>
            {header && <div className="stack-month">{header}</div>}
            <div className={`stack-row ${w.state}`} style={{ "--c": colorFor(w.member_id) } as React.CSSProperties}>
              <span className="stack-line" aria-hidden="true" />
              <Avatar id={w.member_id} name={w.name} className="tile-avatar small" style={{ background: colorFor(w.member_id) }} />
              <div className="stack-main">
                <div className="stack-name">{w.member_id === meId ? `You (${w.name})` : w.name}</div>
                <div className="stack-dates">{dateRange(w)}</div>
                <div className="stack-tags">
                  {tagsFor(w, today, w === nextUp).map((t) => (
                    <span key={t.text} className={`chip ${t.tone === "good" ? "accent" : t.tone === "warn" ? "amber" : t.tone === "bad" ? "rose" : t.tone || "neutral"}`}>{t.text}</span>
                  ))}
                </div>
              </div>
            </div>
          </div>
        );
      })}
      {!all && onShowAll && sorted.length > shown.length && (
        <button className="btn plain" onClick={onShowAll}>See all {sorted.length} weeks</button>
      )}
    </div>
  );
}

function ViewSwitch({ view, onChange }: { view: View; onChange: (v: View) => void }) {
  return (
    <div className="seg" role="tablist" aria-label="Calendar view">
      {(["month", "stack"] as const).map((v) => (
        <button key={v} role="tab" aria-selected={view === v} className={view === v ? "on" : ""} onClick={() => onChange(v)}>
          {v === "month" ? "Month" : "Stack"}
        </button>
      ))}
    </div>
  );
}

export default function Calendar({ weeks, today, meId }: { weeks: CalendarWeek[]; today: string; meId?: number }) {
  // The calendar only appears after the schedule loads in the browser, so reading the saved view here is safe
  const [view, setView] = useState<View>(() =>
    typeof window !== "undefined" && localStorage.getItem(VIEW_KEY) === "stack" ? "stack" : "month"
  );
  const [expanded, setExpanded] = useState(false);

  function choose(v: View) {
    setView(v);
    try {
      localStorage.setItem(VIEW_KEY, v);
    } catch {
      // private mode: just don't remember it
    }
  }

  // Full screen: Escape closes it, and the page behind doesn't scroll
  useEffect(() => {
    if (!expanded) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setExpanded(false);
    document.addEventListener("keydown", onKey);
    const before = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", onKey);
      document.body.style.overflow = before;
    };
  }, [expanded]);

  return (
    <>
      <div className="cal-bar">
        <ViewSwitch view={view} onChange={choose} />
        <button className="cal-expand" onClick={() => setExpanded(true)} aria-label="Open the calendar full screen">⤢</button>
      </div>
      {view === "month" ? (
        <MonthView weeks={weeks} today={today} />
      ) : (
        <StackView weeks={weeks} today={today} meId={meId} onShowAll={() => setExpanded(true)} />
      )}

      {/* Rendered on <body>, so no card or animation around it can squeeze the full-screen view */}
      {expanded && createPortal(
        <div className="cal-full" role="dialog" aria-modal="true" aria-label="Calendar">
          <div className="cal-full-head">
            <h2 className="cal-full-title">Calendar</h2>
            {/* Focus starts inside the full-screen view, so keyboard and screen-reader users land in it */}
            <button className="cal-close" autoFocus onClick={() => setExpanded(false)} aria-label="Close">✕</button>
          </div>
          <div className="cal-full-bar">
            <ViewSwitch view={view} onChange={choose} />
          </div>
          <div className="cal-full-body">
            {view === "month" ? (
              <MonthView weeks={weeks} today={today} big />
            ) : (
              <StackView weeks={weeks} today={today} meId={meId} all />
            )}
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
