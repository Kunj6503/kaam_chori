"use client";
// "Set email & password": for someone signed in who has no password yet (e.g. the admin, signed in from before).
// After this, they sign in with this email and password on any phone.

import { useState } from "react";
import PasswordInput from "./PasswordInput";
import { api } from "@/lib/client";
import { MIN_PASSWORD } from "@/lib/password-rules";

export default function SetupAccount({ email: startEmail, onDone }: { email: string | null; onDone: () => void }) {
  const [open, setOpen] = useState(true);
  const [email, setEmail] = useState(startEmail ?? "");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const res = await api("/api/me/account", { body: { email, password } });
    setBusy(false);
    if (!res.ok) return setError(res.error);
    onDone();
  }

  return (
    <>
      <button className="row tappable" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="row-icon">✉️</span>
        <div className="row-main">
          <div className="row-title">Set email &amp; password</div>
          <div className="row-sub">Needed to sign in on a new phone</div>
        </div>
        <span className="chevron" style={{ transform: open ? "rotate(90deg)" : undefined }}>›</span>
      </button>
      {open && (
        <form className="row-block" onSubmit={save}>
          <label className="field" style={{ marginTop: 0 }}>
            Email
            <input className="input" type="email" name="email" autoComplete="username" autoCapitalize="none" autoCorrect="off" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </label>
          <label className="field">
            Password, at least {MIN_PASSWORD} characters
            <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" />
          </label>
          {error && <p className="notice error" style={{ marginTop: 12 }}>{error}</p>}
          <button className="btn" type="submit" disabled={busy || !email.includes("@") || password.length < MIN_PASSWORD}>
            {busy ? "Saving…" : "Save"}
          </button>
        </form>
      )}
    </>
  );
}
