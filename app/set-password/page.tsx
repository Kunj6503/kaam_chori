"use client";
// Opened from an email link: an invite ("choose your password") or a reset ("choose a new password").
// Saving logs you in straight away.

import PageTransition, { FORWARD } from "@/components/PageTransition";
import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import PasswordInput from "@/components/PasswordInput";
import { api } from "@/lib/client";
import { MIN_PASSWORD } from "@/lib/password-rules";

type LinkInfo = { kind: "invite" | "reset"; name: string; email: string };

function SetPasswordForm() {
  const token = useSearchParams().get("token") ?? "";
  const [info, setInfo] = useState<LinkInfo | null>(null);
  const [linkError, setLinkError] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api<LinkInfo>(`/api/password/link?token=${encodeURIComponent(token)}`).then((res) => {
      if (res.ok) setInfo(res.data);
      else setLinkError(res.error);
    });
  }, [token]);

  async function save(event: React.FormEvent) {
    event.preventDefault();
    if (password !== confirm) {
      setError("The two passwords don't match");
      return;
    }
    setError("");
    setBusy(true);
    const res = await api("/api/password/link", { body: { token, password } });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      return;
    }
    window.location.replace("/"); // full page load: a clean start for the person who just signed in
  }

  if (linkError) {
    return (
      <>
        <p className="notice error">{linkError}</p>
        <Link className="btn" transitionTypes={FORWARD} href="/forgot">Get a new link</Link>
      </>
    );
  }
  if (!info) return <p className="subtitle">Checking your link…</p>;

  const invite = info.kind === "invite";
  return (
    <>
      <div className="login-hero" style={{ paddingTop: 0 }}>
        <h1 className="large-title">{invite ? `Welcome, ${info.name}` : "New password"}</h1>
        <p className="subtitle">
          {invite ? "Choose a password to finish setting up your account." : `Choose a new password for ${info.email}.`}
        </p>
      </div>
      <form onSubmit={save} className="section">
        <div className="group">
          <div className="row-block">
            {/* Lets the phone's password manager save the password under the right email */}
            <input type="email" name="email" autoComplete="username" value={info.email} readOnly hidden />
            <label className="field" style={{ marginTop: 0 }}>
              Email
              <input className="input" value={info.email} disabled />
            </label>
            <label className="field">
              New password, at least {MIN_PASSWORD} characters
              <PasswordInput value={password} onChange={setPassword} autoComplete="new-password" autoFocus />
            </label>
            <label className="field">
              Type it again
              <PasswordInput value={confirm} onChange={setConfirm} autoComplete="new-password" label="Confirm password" />
            </label>
          </div>
        </div>
        {error && <p className="notice error" style={{ marginTop: 12 }}>{error}</p>}
        <button className="btn" type="submit" disabled={busy || password.length < MIN_PASSWORD || !confirm}>
          {busy ? "Saving…" : invite ? "Create my account" : "Save and sign in"}
        </button>
        <p className="section-foot">Saving signs you in here and signs you out on your other phones.</p>
      </form>
    </>
  );
}

export default function SetPasswordPage() {
  return (
    <PageTransition>
    <main className="page">
      <div className="login-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="app-mark" src="/brand-mark.png" alt="Kaam Chori" width={72} height={72} />
      </div>
      <Suspense>
        <SetPasswordForm />
      </Suspense>
    </main>
    </PageTransition>
  );
}
