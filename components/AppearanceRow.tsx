"use client";
// Settings row: Auto (time of day) / Light / Dark (default)
import { useEffect, useState } from "react";
import { getPref, setPref, type ThemePref } from "@/lib/theme";

const OPTIONS: { value: ThemePref; label: string }[] = [
  { value: "auto", label: "Auto" },
  { value: "light", label: "Light" },
  { value: "dark", label: "Dark" },
];

export default function AppearanceRow() {
  const [pref, setState] = useState<ThemePref>("dark");
  useEffect(() => {
    // read the saved choice once in the browser
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setState(getPref());
  }, []);

  return (
    <div className="row-block">
      <div className="inline" style={{ marginTop: 0 }}>
        <span className="row-icon">🌗</span>
        <div className="row-main">
          <div className="row-title">Appearance</div>
          <div className="row-sub">{pref === "auto" ? "Follows the time of day: dark from 8 pm to 5 am" : "Only on this phone"}</div>
        </div>
      </div>
      <div className="segmented" role="radiogroup" aria-label="Appearance" style={{ marginTop: 10 }}>
        {OPTIONS.map((o) => (
          <button
            key={o.value}
            role="radio"
            aria-checked={pref === o.value}
            className={pref === o.value ? "on" : ""}
            onClick={() => {
              setPref(o.value);
              setState(o.value);
            }}
          >
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}
