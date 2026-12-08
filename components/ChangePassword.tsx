"use client";
// "Change password" row in Settings

import { useState } from "react";
import PasswordInput from "./PasswordInput";
import { api } from "@/lib/client";
import { pushEndpoint } from "./ReminderToggle";
import { MIN_PASSWORD } from "@/lib/password-rules";

export default function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    setMessage("");
    setBusy(true);
    // endpoint: this phone keeps its reminders; your other (now signed-out) phones lose theirs
    const res = await api("/api/me/password", { body: { currentPassword, newPassword, endpoint: await pushEndpoint() } });
    setBusy(false);
    if (!res.ok) {
      setMessage(res.error);
      return;
    }
    setCurrentPassword("");
    setNewPassword("");
    setMessage("Password changed. Your other phones are signed out.");
  }

  return (
    <>
      <button className="row tappable" onClick={() => setOpen(!open)} aria-expanded={open}>
        <span className="row-icon">🔑</span>
        <span className="row-main row-title">Change password</span>
        <span className="chevron" style={{ transform: open ? "rotate(90deg)" : undefined }}>›</span>
      </button>
      {open && (
        <form className="row-block" onSubmit={save}>
          <label className="field">
            Current password
            <PasswordInput value={currentPassword} onChange={setCurrentPassword} autoComplete="current-password" label="Current password" />
          </label>
          <label className="field">
            New password, at least {MIN_PASSWORD} characters
            <PasswordInput value={newPassword} onChange={setNewPassword} autoComplete="new-password" label="New password" />
          </label>
          <button className="btn" type="submit" disabled={busy || !currentPassword || newPassword.length < MIN_PASSWORD}>
            Save new password
          </button>
          {message && <p className="section-foot">{message}</p>}
        </form>
      )}
    </>
  );
}
