"use client";
// First-time intro: a few friendly steps explaining how the app works.
// Shown once per person on each phone; "Show the intro again" in Settings brings it back.
import { useEffect, useState } from "react";

export const tourKey = (memberId: number) => `tour-done-${memberId}`;

export function tourDone(memberId: number): boolean {
  try {
    return localStorage.getItem(tourKey(memberId)) === "1";
  } catch {
    return true; // storage blocked: don't keep showing it
  }
}

function markTourDone(memberId: number) {
  try {
    localStorage.setItem(tourKey(memberId), "1");
  } catch {}
}

export function resetTour(memberId: number) {
  try {
    localStorage.removeItem(tourKey(memberId));
  } catch {}
}

type Step = { emoji: string; title: string; body: string };

export default function Tour({
  name,
  memberId,
  isAdmin,
  onDone,
}: {
  name: string;
  memberId: number;
  isAdmin: boolean;
  onDone: () => void;
}) {
  const steps: Step[] = [
    {
      emoji: "👋",
      title: `કેમ છો, ${name}! 👋`,
      body: "Welcome to Kaam Chori. It keeps track of whose weekend it is to clean, so nobody has to remember or argue about it.",
    },
    {
      emoji: "🗓️",
      title: "One weekend each",
      body: "Everyone takes a turn in order. Clean any time Friday to Sunday; Monday is the last day. The big card on top always shows who's on duty.",
    },
    {
      emoji: "✅",
      title: "Tick it off",
      body: "On your weekend, tap Let's do it, tick the quick checklist and submit. Everyone gets a notification that the house is clean.",
    },
    {
      emoji: "🔁",
      title: "Can't make it? Swap",
      body: "Ask a housemate to take your weekend and you take their next one, so it stays fair. Missing Monday without an extension means 2 extra weeks.",
    },
    {
      emoji: "🔔",
      title: "Stay in the loop",
      body: "Turn on reminders in Settings (tap your initial). The bell shows updates like swaps and finished cleanings. The anonymous board is for honest feedback, no names.",
    },
    ...(isAdmin
      ? [
          {
            emoji: "🏠",
            title: "You're the admin",
            body: "Invite housemates by email, change the order, extend deadlines and forgive penalties. House settings live in Settings.",
          },
        ]
      : []),
  ];
  const [index, setIndex] = useState(0);
  const step = steps[index];
  const last = index === steps.length - 1;

  function finish() {
    markTourDone(memberId);
    onDone();
  }

  // Escape works like Skip (keyboard users)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      markTourDone(memberId);
      onDone();
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [memberId, onDone]);

  return (
    <div className="tour-backdrop" role="dialog" aria-modal="true" aria-labelledby="tour-title">
      <div className="tour">
        <button className="tour-skip link" onClick={finish}>Skip</button>
        <div className="tour-art" key={index} aria-hidden>{step.emoji}</div>
        <h2 id="tour-title" className="tour-title">{step.title}</h2>
        <p className="tour-body">{step.body}</p>
        <div className="tour-dots" aria-label={`Step ${index + 1} of ${steps.length}`}>
          {steps.map((_, i) => (
            <span key={i} className={i === index ? "on" : ""} />
          ))}
        </div>
        <button className="btn dark" autoFocus onClick={() => (last ? finish() : setIndex(index + 1))}>
          {last ? "Let's go" : "Next"}
        </button>
        {index > 0 && (
          <button className="btn plain" onClick={() => setIndex(index - 1)}>
            Back
          </button>
        )}
      </div>
    </div>
  );
}
