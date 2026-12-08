"use client";
// Full-screen "Nice work!" moment after submitting the checklist: the mascot jumps and sparkles burst.
import { useEffect } from "react";

// Where each sparkle flies to, in px from the mascot's middle
const SPARKLES = [
  [-130, -70], [-95, -130], [0, -150], [100, -125], [135, -55],
  [-140, 35], [140, 45], [-75, 95], [85, 100],
];

export default function Celebration({ nextName, onClose }: { nextName: string; onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="party" onClick={onClose} role="presentation">
      <div className="party-card" role="dialog" aria-modal="true" aria-labelledby="party-title" onClick={(e) => e.stopPropagation()}>
        <div className="party-stage" aria-hidden="true">
          {SPARKLES.map(([x, y], i) => (
            <span key={i} className="party-spark" style={{ "--x": `${x}px`, "--y": `${y}px` } as React.CSSProperties}>
              ✦
            </span>
          ))}
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img className="party-mascot" src="/mascot/happy.png" alt="" />
        </div>
        <h2 id="party-title">Nice work! The house thanks you.</h2>
        <p className="muted">Everyone&apos;s been told. {nextName} is up next.</p>
        <button className="btn" autoFocus onClick={onClose}>Yay!</button>
      </div>
    </div>
  );
}
