"use client";
// Password box with a Show / Hide button. `autoComplete` tells the phone's password manager
// what this is: "current-password" (sign in) or "new-password" (offers a strong password and saves it).

import { useState } from "react";

type Props = {
  value: string;
  onChange: (value: string) => void;
  autoComplete: "current-password" | "new-password";
  label?: string;
  autoFocus?: boolean;
};

export default function PasswordInput({ value, onChange, autoComplete, label = "Password", autoFocus }: Props) {
  const [visible, setVisible] = useState(false);
  return (
    <div className="pw-wrap">
      <input
        className="input"
        type={visible ? "text" : "password"}
        name={autoComplete === "new-password" ? "new-password" : "password"}
        autoComplete={autoComplete}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        aria-label={label}
        autoFocus={autoFocus}
        required
      />
      <button type="button" className="link pw-toggle" onClick={() => setVisible(!visible)} aria-label={visible ? "Hide password" : "Show password"}>
        {visible ? "Hide" : "Show"}
      </button>
    </div>
  );
}
