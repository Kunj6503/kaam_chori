"use client";

import PageTransition, { FORWARD } from "@/components/PageTransition";
import { startTransition, useCallback, useEffect, useState, ViewTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { prettyDate, addDays } from "@/lib/dates";
import type { Phase } from "@/lib/rotation";
import { timeOfDay } from "@/lib/theme";
import { pickRoast } from "@/lib/roasts";
import Calendar, { type CalendarWeek, colorFor } from "@/components/Calendar";
import Avatar from "@/components/Avatar";
import Celebration from "@/components/Celebration";
import ConfirmSheet, { type ConfirmRequest } from "@/components/ConfirmSheet";
import Tour, { tourDone } from "@/components/Tour";
import { api, peek, prefetch } from "@/lib/client";
import { daysBetween } from "@/lib/dates";

type Me = { id: number; name: string; is_admin: boolean };

type Turn = {
  id: number;
  member_id: number;
  name: string;
  slot_name: string;
  swapped: boolean;
  swap_from_id: number | null;
  swap_from_name: string | null;
  excused: boolean;
  week_start: string;
  deadline: string;
  kind: "regular" | "penalty";
  status: string;
  extended: boolean;
  extended_until: string | null;
  latest_extension: string;
  done_at: string | null;
  phase: Phase;
};

type Upcoming = { week_start: string; member_id: number; name: string; kind: "regular" | "penalty"; swapped: boolean; slot_name: string };

type SwapRequest = {
  id: number;
  turn_id: number;
  from_member_id: number;
  from_name: string;
  to_member_id: number;
  to_name: string;
};

type ChecklistItem = { id: string; label: string };

type HistoryTurn = {
  id: number;
  member_id: number;
  done_day: string | null;
  name: string;
  slot_name: string;
  swapped: boolean;
  excused: boolean;
  week_start: string;
  kind: "regular" | "penalty";
  status: "done" | "late" | "missed";
  done_at: string | null;
};

const STATUS: Record<Phase, { text: string; tone: "" | "good" | "warn" | "bad" }> = {
  upcoming: { text: "Starts soon", tone: "" },
  open: { text: "Clean any time this weekend", tone: "" },
  "last-day": { text: "Last day today", tone: "warn" },
  extended: { text: "Extended by the admin", tone: "warn" },
  overdue: { text: "Monday deadline passed", tone: "bad" },
  done: { text: "Cleaned", tone: "good" },
  late: { text: "Cleaned, a bit late", tone: "good" },
  missed: { text: "Missed", tone: "bad" },
};

const HISTORY_CHIP: Record<HistoryTurn["status"], { text: string; tone: string }> = {
  done: { text: "Done", tone: "accent" },
  late: { text: "Late", tone: "amber" },
  missed: { text: "Missed", tone: "rose" },
};

const CAN_FINISH: Phase[] = ["open", "last-day", "extended"];
const CAN_EXTEND: Phase[] = ["open", "last-day", "extended", "overdue"];
const CAN_SWAP: Phase[] = ["upcoming", "open", "last-day"];


function dayNumber(date: string) {
  return Number(date.slice(8, 10));
}

function greeting(name: string) {
  switch (timeOfDay(new Date().getHours())) {
    case "morning":
      return `કેમ છો, ${name}? ☀️`;
    case "afternoon":
      return `જમ્યા કે નહીં, ${name}? 🍛`;
    case "evening":
      return `શું ચાલે, ${name}? 🌇`;
    default:
      return `સૂવાનું નથી, ${name}? 🌙`;
  }
}

// "2026-11-29" → "Sunday"
function weekday(date: string) {
  return new Date(date + "T12:00:00Z").toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

type MeData = { member: Me; unread: number };
type CurrentData = {
  current: Turn;
  previous: Turn | null;
  today: string;
  upcoming: Upcoming[];
  members: { id: number; name: string }[];
  swapRequests: SwapRequest[];
  checklist: ChecklistItem[];
  address: string;
};

// The launch splash plays once per app open (a full reload starts over)
let launched = false;

export default function Home() {
  const router = useRouter();
  // Coming back from another page: start from the last answers (lib/client.ts peek), so home slides
  // in already filled instead of as grey boxes; load() then refreshes them in the background.
  const [cachedMe] = useState(() => peek<MeData>("/api/me"));
  const [cached] = useState(() => peek<CurrentData>("/api/turns/current"));
  const [me, setMe] = useState<Me | null>(cachedMe?.member ?? null);
  const [splash] = useState(() => !launched); // first open of the app: splash instead of skeletons
  const [unread, setUnread] = useState(cachedMe?.unread ?? 0);
  const [current, setCurrent] = useState<Turn | null>(cached?.current ?? null);
  const [previous, setPrevious] = useState<Turn | null>(cached?.previous ?? null);
  const [today, setToday] = useState(cached?.today ?? "");
  const [upcoming, setUpcoming] = useState<Upcoming[]>(cached?.upcoming ?? []);
  const [history, setHistory] = useState<HistoryTurn[]>(() => peek<{ turns: HistoryTurn[] }>("/api/turns/history")?.turns ?? []);
  const [members, setMembers] = useState<{ id: number; name: string }[]>(cached?.members ?? []);
  const [swapRequests, setSwapRequests] = useState<SwapRequest[]>(cached?.swapRequests ?? []);
  const [address, setAddress] = useState(cached?.address ?? "");
  const [checklist, setChecklist] = useState<ChecklistItem[]>(cached?.checklist ?? []);
  const [ticked, setTicked] = useState<string[]>([]);
  const [checking, setChecking] = useState(false); // checklist open
  const [swapTo, setSwapTo] = useState("");
  const [extendTo, setExtendTo] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [celebrate, setCelebrate] = useState(""); // "Nice work" message after submitting
  const [loaded, setLoaded] = useState(!!(cachedMe && cached));
  const [loadError, setLoadError] = useState("");
  const [toast, setToast] = useState("");
  const [confirming, setConfirming] = useState<ConfirmRequest | null>(null);
  const [showTour, setShowTour] = useState(false);
  const [roastShuffle, setRoastShuffle] = useState(0);

  const load = useCallback(async () => {
    const meRes = await api<MeData>("/api/me");
    if (!meRes.ok) {
      if (meRes.status === 401) router.replace("/login");
      else setLoadError(meRes.error);
      return;
    }
    setMe(meRes.data.member);
    if (!tourDone(meRes.data.member.id)) setShowTour(true); // first time on this phone
    setUnread(meRes.data.unread ?? 0);
    // Number on the app icon (iPhone, when added to the Home Screen)
    const nav = navigator as Navigator & { setAppBadge?: (n: number) => Promise<void>; clearAppBadge?: () => Promise<void> };
    if (meRes.data.unread > 0) nav.setAppBadge?.(meRes.data.unread).catch(() => {});
    else nav.clearAppBadge?.().catch(() => {});

    const [currentRes, historyRes] = await Promise.all([
      api<CurrentData>("/api/turns/current"),
      api<{ turns: HistoryTurn[] }>("/api/turns/history"),
    ]);
    if (!currentRes.ok) {
      setLoadError(currentRes.error);
      return;
    }
    const d = currentRes.data;
    const show = () => {
      setCurrent(d.current);
      setPrevious(d.previous);
      setToday(d.today);
      setUpcoming(d.upcoming);
      setMembers(d.members);
      setSwapRequests(d.swapRequests);
      setChecklist(d.checklist ?? []);
      setAddress(d.address ?? "");
      if (historyRes.ok) setHistory(historyRes.data.turns ?? []);
      setLoadError("");
      setError(""); // an old "No connection" goes away once loading works again
      setLoaded(true);
    };
    // The first load swaps the splash for home inside a transition, so <ViewTransition> fades it out
    if (!launched) startTransition(show);
    else show();
    launched = true;
    // Fill the other pages' data now, so they slide in already filled the first time too
    prefetch(["/api/me/profile", "/api/activity", "/api/notes"]);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
    // Stay fresh: reload when the app comes back to the screen, and every minute while open
    const onVisible = () => document.visibilityState === "visible" && load();
    document.addEventListener("visibilitychange", onVisible);
    const timer = setInterval(() => document.visibilityState === "visible" && load(), 60_000);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      clearInterval(timer);
    };
  }, [load]);

  // Toasts disappear by themselves
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(""), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  // Ask before doing something with consequences
  function confirmThen(request: Omit<ConfirmRequest, "onConfirm">, run: () => void) {
    setConfirming({ ...request, onConfirm: run });
  }

  async function action(path: string, body?: object, success?: string) {
    setBusy(true);
    setError("");
    const res = await api<{ next?: { name: string } }>(path, { body: body ?? {} });
    setBusy(false);
    if (!res.ok) {
      // 409 = the week changed on another phone (e.g. the admin already marked it done):
      // close the checklist and show what is true now, then explain
      if (res.status === 409) {
        setChecking(false);
        setTicked([]);
        await load();
      }
      setError(res.error);
      return;
    }
    setSwapTo("");
    setExtendTo("");
    setChecking(false);
    setTicked([]);
    if (path.endsWith("/done")) setCelebrate(res.data.next?.name ?? "");
    else {
      setCelebrate(""); // e.g. after Undo the "Nice work!" no longer fits
      if (success) setToast(success);
    }
    load();
  }


  const isMyTurn = !!me && !!current && me.id === current.member_id;
  const isAdmin = !!me?.is_admin;
  const canFinish = !!current && CAN_FINISH.includes(current.phase) && (isMyTurn || isAdmin);
  const outgoing = swapRequests.find((r) => current && r.from_member_id === current.member_id);
  const incoming = swapRequests.filter((r) => me && (r.to_member_id === me.id || isAdmin));
  const canSwap = !!current && current.kind === "regular" && CAN_SWAP.includes(current.phase) && (isMyTurn || isAdmin);
  const canUnswap =
    !!current && current.status === "pending" && current.swap_from_id !== null &&
    (isAdmin || me?.id === current.member_id || me?.id === current.swap_from_id);
  const canForgive = isAdmin && !!current && current.status === "pending" && current.kind === "penalty";
  const canExtend = isAdmin && !!current && CAN_EXTEND.includes(current.phase);
  const extendDays =
    current && today
      ? [4, 5, 6].map((n) => addDays(current.week_start, n)).filter((d) => d >= today && d <= current.latest_extension)
      : [];

  // "Done" tapped by mistake: the finished week is `previous` (or `current` if it's the latest)
  const doneTurn = current && ["done", "late"].includes(current.status) ? current : previous;
  const canUndo =
    !!doneTurn && ["done", "late"].includes(doneTurn.status) && !!today && today <= doneTurn.deadline &&
    (me?.id === doneTurn.member_id || isAdmin);

  const status = current ? STATUS[current.phase] : null;
  // Encouraging hero text
  const hero = (() => {
    if (!current) return { kicker: "", title: "", cheer: "" };
    const who = current.name;
    switch (current.phase) {
      case "done":
      case "late":
        return { kicker: "This weekend", title: isMyTurn ? "All done ✨" : `Thanks, ${who}!`, cheer: "The house is sparkling." };
      case "upcoming":
        return isMyTurn
          ? { kicker: "Coming up for you", title: "You're next", cheer: `Starts ${prettyDate(current.week_start)}. You'll smash it.` }
          : { kicker: "Up next", title: who, cheer: `Starts ${prettyDate(current.week_start)}` };
      case "overdue":
        return isMyTurn
          ? { kicker: "Your weekend", title: "Still to do", cheer: "Monday's gone. Ask the admin for a little more time." }
          : { kicker: "On duty", title: who, cheer: "Monday's deadline passed." };
      case "last-day":
      case "extended":
        return isMyTurn
          ? { kicker: "Your weekend to shine", title: "Last day!", cheer: "Almost there, you can do it ⏰" }
          : { kicker: "On duty this weekend", title: who, cheer: "Last day today" };
      default:
        return isMyTurn
          ? { kicker: "Your weekend to shine", title: "You're up!", cheer: "You've got this 💪" }
          : { kicker: "On duty this weekend", title: who, cheer: `${who}'s got it this weekend 🙌` };
    }
  })();

  // Ring: days left until the deadline (or until the week starts)
  const ring = (() => {
    if (!current || !today || current.status !== "pending") return null;
    if (current.phase === "upcoming") {
      const n = daysBetween(today, current.week_start);
      return { value: n, label: n === 1 ? "day to go" : "days to go", fill: 1 };
    }
    if (current.phase === "overdue") return null;
    const total = daysBetween(current.week_start, current.deadline) + 1;
    const left = daysBetween(today, current.deadline) + 1;
    return { value: left, label: left === 1 ? "day left" : "days left", fill: Math.max(0.08, left / total) };
  })();

  // House streak: finished weeks in a row (newest first) that weren't missed
  const streak = (() => {
    let n = 0;
    for (const t of history) {
      if (t.status === "missed") break;
      n++;
    }
    return n;
  })();
  const lastDone = history[0] && history[0].status !== "missed" ? history[0] : null;

  const allTicked = checklist.length > 0 && checklist.every((item) => ticked.includes(item.id));

  // Calendar: finished weeks, this week, and the weeks ahead
  const calendarWeeks: CalendarWeek[] = [
    ...history.map((t) => ({
      member_id: t.member_id,
      name: t.name,
      week_start: t.week_start,
      state: "past" as const,
      status: t.status,
      done_day: t.done_day,
      excused: t.excused,
      kind: t.kind,
      swapped: t.swapped,
      slot_name: t.slot_name,
    })),
    ...(current && current.status === "pending"
      ? [{ member_id: current.member_id, name: current.name, week_start: current.week_start, state: (current.phase === "upcoming" ? "upcoming" : "current") as CalendarWeek["state"], status: "pending" as const, kind: current.kind, swapped: current.swapped, slot_name: current.slot_name, deadline: current.deadline }]
      : []),
    ...upcoming.map((w) => ({ member_id: w.member_id, name: w.name, week_start: w.week_start, state: "upcoming" as const, kind: w.kind, swapped: w.swapped, slot_name: w.slot_name })),
  ];

  // App launch: logo on the app's background until the schedule is ready (no "Cleaning" placeholder)
  if (splash && !loaded && !loadError) {
    return (
      <ViewTransition exit="splash-out" default="none">
        <main className="splash" aria-busy="true" aria-label="Loading Kaam Chori">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="app-mark" src="/brand-mark.png" alt="" width={72} height={72} />
          <p className="splash-name">Kaam Chori</p>
        </main>
      </ViewTransition>
    );
  }

  return (
    <PageTransition>
    <main className={splash ? "page rise" : "page"}>
      <header className="topbar">
        <div>
          {address && (
            <p className="place">
              <svg viewBox="0 0 16 16" aria-hidden><path d="M8 15s5-4.6 5-8.5A5 5 0 0 0 3 6.5C3 10.4 8 15 8 15Z" /><circle cx="8" cy="6.5" r="1.8" /></svg>
              {address}
            </p>
          )}
          <h1 className="large-title">{me ? greeting(me.name) : "\u00a0"}</h1>
        </div>
        {me && (
          <div className="top-actions">
          <Link transitionTypes={FORWARD} href="/activity" className="bell" aria-label={unread > 0 ? `${unread} new updates` : "Updates"}>
            <svg viewBox="0 0 24 24" aria-hidden>
              <path d="M18 16v-5a6 6 0 1 0-12 0v5l-1.5 2h15L18 16Z" />
              <path d="M10 20.5a2 2 0 0 0 4 0" />
            </svg>
            {unread > 0 && <span className="badge-count">{unread > 9 ? "9+" : unread}</span>}
          </Link>
          <Link transitionTypes={FORWARD} href="/settings" className="me-link" aria-label="Settings and profile">
            <Avatar id={me.id} name={me.name} className="me-avatar" style={{ background: colorFor(me.id) }} morph="my-avatar" />
          </Link>
          </div>
        )}
      </header>

      {/* Floats at the bottom, so it is seen even when scrolled down to the checklist */}
      {error && (
        <div className="float-error" role="alert">
          <span>{error}</span>
          <button className="link" onClick={() => setError("")} aria-label="Dismiss">✕</button>
        </div>
      )}

      {!loaded && !loadError && (
        <div aria-busy="true" aria-label="Loading">
          <div className="skeleton hero-skel" />
          <div className="skeleton card-skel" />
          <div className="skeleton card-skel" />
        </div>
      )}

      {!loaded && loadError && (
        <div className="cheer-card" role="alert">
          <span className="cheer-emoji">📡</span>
          <div className="row-main">
            <b>Couldn&apos;t load the schedule</b>
            <div className="muted">{loadError}</div>
          </div>
          <button className="btn small" onClick={() => { setLoadError(""); load(); }}>Try again</button>
        </div>
      )}

      {canUndo && doneTurn && (
        <div className="undo-bar">
          <span>
            {doneTurn.member_id === me?.id ? "You" : doneTurn.name} marked {prettyDate(doneTurn.week_start)} as cleaned.
          </span>
          <button className="link" disabled={busy} onClick={() =>
              confirmThen(
                { title: "Mark as not cleaned?", message: "The week opens again and next week's turn is taken back.", confirmLabel: "Undo cleaning", destructive: true },
                () => action(`/api/turns/${doneTurn.id}/undo`, undefined, "Marked as not cleaned")
              )
            }>
            Undo
          </button>
        </div>
      )}

      {current && today && (
        <div className="roast" role="note">
          <span className="roast-emoji" aria-hidden>{isMyTurn ? "🧹" : "👀"}</span>
          <p className="roast-text">
            {pickRoast({ mine: isMyTurn, phase: current.phase, name: current.name, today, shuffle: roastShuffle })}
          </p>
          <button className="roast-next" onClick={() => setRoastShuffle(roastShuffle + 1)} aria-label="Another one">
            🔄
          </button>
        </div>
      )}

      {current && status && (
        <section className={`hero sunny ${isMyTurn && current.status === "pending" ? "mine" : ""}`}>
          <div className="hero-top">
            <div className="hero-text">
              <p className="hero-kicker">{hero.kicker}</p>
              <h2 className="hero-name">{hero.title}</h2>
              <p className={`hero-cheer ${status.tone}`}>{hero.cheer}</p>
            </div>
            {ring && (
              <div className="ring" style={{ "--p": ring.fill } as React.CSSProperties} aria-label={`${ring.value} ${ring.label}`}>
                <div>
                  <b>{ring.value}</b>
                  {ring.label}
                </div>
              </div>
            )}
          </div>

          <div className="pills">
            {current.status === "pending" && <span className="pill">🧽 {checklist.length} quick tasks</span>}
            {current.status === "pending" && <span className="pill">Due {prettyDate(current.deadline).split(",")[0]}</span>}
            {current.kind === "penalty" && <span className="pill warn">Penalty week</span>}
            {current.swapped && <span className="pill">🔁 Covering {current.slot_name}</span>}
            {current.extended_until && current.status === "pending" && <span className="pill warn">Extended, counts as late</span>}
          </div>

          {canFinish && !checking && (
            <button className="btn dark" disabled={busy} onClick={() => setChecking(true)}>
              {isMyTurn ? "Let's do it" : `Mark ${current.name}'s week as cleaned`}
            </button>
          )}

          {canFinish && checking && (
            <div className="checklist">
              <p className="checklist-title">Tick everything you did</p>
              {checklist.map((item) => {
                const on = ticked.includes(item.id);
                return (
                  <button
                    key={item.id}
                    className={`check-row ${on ? "on" : ""}`}
                    role="checkbox"
                    aria-checked={on}
                    onClick={() => setTicked(on ? ticked.filter((id) => id !== item.id) : [...ticked, item.id])}
                  >
                    <span className="check-circle" aria-hidden>
                      <svg viewBox="0 0 16 16"><path d="M3.5 8.5l3 3 6-7" /></svg>
                    </span>
                    {item.label}
                  </button>
                );
              })}
              <button
                className="btn"
                disabled={busy || !allTicked}
                onClick={() => action(`/api/turns/${current.id}/done`, { checklist: ticked })}
              >
                {allTicked ? "Submit: all done" : `${ticked.length} of ${checklist.length} ticked`}
              </button>
              <button className="btn plain" onClick={() => { setChecking(false); setTicked([]); }}>
                Not yet
              </button>
              <p className="section-foot" style={{ margin: "4px 0 0", textAlign: "center" }}>
                Everyone gets a notification when you submit.
              </p>
            </div>
          )}

          {canUnswap && (
            <button className="btn plain" disabled={busy} onClick={() =>
              confirmThen(
                { title: "Undo this swap?", message: `${current.swap_from_name} cleans this week again, and their payback week is cancelled.`, confirmLabel: "Undo swap" },
                () => action(`/api/turns/${current.id}/unswap`, undefined, "Swap undone")
              )
            }>
              Undo swap (back to {current.swap_from_name})
            </button>
          )}

          {canSwap && outgoing && (
            <div className="panel">
              <div className="inline">
                <span className="row-main muted">Waiting for {outgoing.to_name} to accept your swap</span>
                <button className="link" disabled={busy} onClick={() => action(`/api/swaps/${outgoing.id}/cancel`, undefined, "Request cancelled")}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {canSwap && !outgoing && (
            <details className="panel">
              <summary>Swap this week</summary>
              <div className="panel-body">
                <p>
                  They clean this week and {isMyTurn ? "you take" : `${current.name} takes`} their next turn, so turns stay
                  equal.
                </p>
                <select className="input" value={swapTo} onChange={(e) => setSwapTo(e.target.value)}>
                  <option value="">Choose a housemate</option>
                  {members
                    .filter((m) => m.id !== current.member_id)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.name}
                      </option>
                    ))}
                </select>
                <div className="btn-row">
                  <button
                    className="btn tinted"
                    disabled={busy || !swapTo}
                    onClick={() => action("/api/swaps", { turnId: current.id, toMemberId: Number(swapTo) }, "Swap request sent")}
                  >
                    Ask to swap
                  </button>
                  {isAdmin && (
                    <button
                      className="btn tinted"
                      disabled={busy || !swapTo}
                      onClick={() => {
                        const to = members.find((m) => m.id === Number(swapTo))?.name ?? "them";
                        confirmThen(
                          { title: `Swap with ${to} now?`, message: `${to} cleans this week without accepting first, and ${current.name} takes ${to}'s next turn.`, confirmLabel: "Swap now" },
                          () => action("/api/swaps", { turnId: current.id, toMemberId: Number(swapTo), now: true }, `Swapped with ${to}`)
                        );
                      }}
                    >
                      Swap now
                    </button>
                  )}
                </div>
              </div>
            </details>
          )}

          {(canExtend || canForgive) && (
            <details className="panel">
              <summary>
                <span>
                  {canExtend && canForgive
                    ? "Deadline and penalty"
                    : canForgive
                      ? "Forgive the penalty"
                      : current.extended_until
                        ? "Change the deadline"
                        : "Extend the deadline"}
                  <span className="chip neutral">Admin only</span>
                </span>
              </summary>
              <div className="panel-body">
                {canForgive && (
                  <div className="admin-block">
                    {canExtend && <div className="row-title">Forgive the penalty</div>}
                    <p>This week goes to whoever is next in order instead.</p>
                    <button className="btn tinted" disabled={busy} onClick={() =>
                      confirmThen(
                        { title: "Forgive the penalty?", message: `${current.name} won't owe any more weeks, and this week goes to whoever is next.`, confirmLabel: "Forgive penalty" },
                        () => action(`/api/turns/${current.id}/forgive`, undefined, "Penalty forgiven")
                      )
                    }>
                      Forgive penalty
                    </button>
                  </div>
                )}
                {canExtend && (
                  <div className="admin-block">
                    {(canForgive || current.extended_until) && (
                      <div className="row-title">
                        {current.extended_until ? `Extended to ${prettyDate(current.extended_until)}` : "Extend the deadline"}
                      </div>
                    )}
                    <p>Pick a new last day. Finishing after Monday counts as late.</p>
                    {extendDays.length > 0 && (
                      <div className="day-picker" role="radiogroup" aria-label="New deadline">
                        {extendDays.map((d) => {
                          const isCurrent = d === current.extended_until;
                          const on = extendTo === d || (!extendTo && isCurrent);
                          return (
                            <button
                              key={d}
                              role="radio"
                              aria-checked={on}
                              className={`day-choice ${on ? "on" : ""}`}
                              onClick={() => setExtendTo(isCurrent ? "" : d)}
                            >
                              {prettyDate(d).split(",")[0]}
                              <b>{dayNumber(d)}</b>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {extendTo && extendTo !== current.extended_until && (
                      <button
                        className="btn"
                        disabled={busy}
                        onClick={() => action(`/api/turns/${current.id}/extend`, { until: extendTo }, `Deadline moved to ${prettyDate(extendTo)}`)}
                      >
                        Extend to {prettyDate(extendTo)}
                      </button>
                    )}
                    {/* After Tuesday, removing it would mark the week missed at once, so only another day can be picked */}
                    {current.extended_until && today <= addDays(current.week_start, 4) && (
                      <button
                        className="btn danger"
                        disabled={busy}
                        onClick={() =>
                          confirmThen(
                            { title: "Remove the extension?", message: "The deadline goes back to Monday.", confirmLabel: "Remove extension", destructive: true },
                            () => action(`/api/turns/${current.id}/extend`, { until: null }, "Extension removed")
                          )
                        }
                      >
                        Remove extension
                      </button>
                    )}
                  </div>
                )}
              </div>
            </details>
          )}
        </section>
      )}

      {current &&
        incoming.map((r) => (
          <section key={r.id} className="hero request">
            <p className="hero-kicker">Swap request</p>
            <p className="hero-status">
              {r.from_name} asks {me?.id === r.to_member_id ? "you" : r.to_name} to clean the week of{" "}
              {prettyDate(current.week_start)}.
            </p>
            <p className="hero-note">
              {r.from_name} then takes {me?.id === r.to_member_id ? "your" : `${r.to_name}'s`} next turn.
            </p>
            <div className="btn-row">
              <button className="btn" disabled={busy} onClick={() => action(`/api/swaps/${r.id}/respond`, { accept: true }, "Swap accepted")}>
                {me?.id === r.to_member_id ? "Accept" : `Approve for ${r.to_name}`}
              </button>
              <button className="btn tinted" disabled={busy} onClick={() => action(`/api/swaps/${r.id}/respond`, { accept: false }, "Swap declined")}>
                Decline
              </button>
            </div>
          </section>
        ))}

      {history.length > 0 && (
        <div className="cheer-card">
          <span className="cheer-emoji">{streak > 0 ? "🔥" : "🌱"}</span>
          <div className="row-main">
            <b className="cheer-big">{streak > 0 ? `${streak} clean ${streak === 1 ? "week" : "weeks"} in a row` : "Start a new streak"}</b>
            <div className="muted">
              {streak >= 3 ? "The house is on a roll. Keep it going!" : streak > 0 ? "Nice start. Let's keep it going!" : "One clean weekend and you're on your way."}
            </div>
          </div>
        </div>
      )}

      {lastDone && (
        <div className="cheer-card">
          <Avatar id={lastDone.member_id} name={lastDone.name} className="tile-avatar small" style={{ background: colorFor(lastDone.member_id) }} />
          <div className="row-main">
            <b>{lastDone.member_id === me?.id ? "Thanks, you!" : `Thanks, ${lastDone.name}!`}</b>
            <div className="muted">
              Last weekend sparkled ✨{lastDone.done_day ? ` Done ${weekday(lastDone.done_day)}` : ""}
            </div>
          </div>
        </div>
      )}

      {upcoming.length > 0 && (
        <section className="section">
          <h3 className="section-title">Next up</h3>
          <div className="tiles">
            {upcoming.slice(0, 3).map((w) => (
              <div key={w.week_start} className="tile">
                <Avatar id={w.member_id} name={w.name} className="tile-avatar" style={{ background: colorFor(w.member_id) }} />
                <span className="tile-name">{w.member_id === me?.id ? "You" : w.name}</span>
                <span className="tile-date">{prettyDate(w.week_start).split(", ")[1]}</span>
                {w.kind === "penalty" && <span className="chip amber" style={{ margin: "4px 0 0" }}>Penalty</span>}
              </div>
            ))}
          </div>
        </section>
      )}

      {current && today && (
        <section className="section">
          <h3 className="section-title">Calendar</h3>
          <div className="group">
            <Calendar weeks={calendarWeeks} today={today} meId={me?.id} />
          </div>
        </section>
      )}

      <section className="section">
        <div className="group">
          <Link transitionTypes={FORWARD} href="/board" className="row tappable">
            <span className="row-icon">💬</span>
            <div className="row-main">
              <div className="row-title">Anonymous board</div>
              <div className="row-sub">Requests and cleaning feedback, no names</div>
            </div>
            <span className="chevron">›</span>
          </Link>
        </div>
      </section>

      {history.length > 0 && (
        <section className="section">
          <h3 className="section-title">History</h3>
          <div className="group">
            {history.map((t) => (
              <div key={t.id} className="row">
                <div className="row-main">
                  <div className="row-title">
                    {t.name}
                    <span className={`chip ${t.status === "missed" && t.excused ? "neutral" : HISTORY_CHIP[t.status].tone}`}>
                      {t.status === "missed" && t.excused ? "Excused" : HISTORY_CHIP[t.status].text}
                    </span>
                    {t.kind === "penalty" && <span className="chip amber">Penalty</span>}
                  </div>
                  {t.swapped && <div className="row-sub">Covered {t.slot_name}&apos;s turn</div>}
                </div>
                <span className="row-value">{prettyDate(t.week_start)}</span>
              </div>
            ))}
          </div>
        </section>
      )}


      {toast && <div className="toast" role="status">{toast}</div>}
      <ConfirmSheet request={confirming} onClose={() => setConfirming(null)} />
      {celebrate && <Celebration nextName={celebrate} onClose={() => setCelebrate("")} />}
      {showTour && me && loaded && (
        <Tour name={me.name} memberId={me.id} isAdmin={me.is_admin} onDone={() => setShowTour(false)} />
      )}
    </main>
    </PageTransition>
  );
}
