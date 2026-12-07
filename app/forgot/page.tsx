"use client";
// "Forgot password?": enter your email, get a one-time reset link.

import PageTransition, { BACK } from "@/components/PageTransition";
import { Suspense, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { api } from "@/lib/client";

function ForgotForm() {
  const params = useSearchParams();
  const [email, setEmail] = useState(params.get("email") ?? "");
  const [sent, setSent] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const res = await api<{ message: string }>("/api/password/forgot", { body: { email } });
    setBusy(false);
    if (!res.ok) setError(res.error);
    else setSent(res.data.message);
  }

  if (sent) {
    return (
      <>
        <p className="notice success">{sent}</p>
        <p className="section-foot">The link works once and expires in 1 hour. Open it on this phone.</p>
      </>
    );
  }

  return (
    <form onSubmit={submit} className="section">
      <div className="group">
        <div className="row-block">
          <label className="field" style={{ marginTop: 0 }}>
            Email
            <input
              className="input"
              type="email"
              name="email"
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              inputMode="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoFocus
            />
          </label>
        </div>
      </div>
      {error && <p className="notice error" style={{ marginTop: 12 }}>{error}</p>}
      <button className="btn" type="submit" disabled={busy || !email.trim()}>
        {busy ? "Sending…" : "Email me a reset link"}
      </button>
    </form>
  );
}

export default function ForgotPage() {
  return (
    <PageTransition>
    <main className="page">
      <Link className="back" transitionTypes={BACK} href="/login">‹ Sign in</Link>
      <div className="login-hero">
        <h1 className="large-title">Reset password</h1>
        <p className="subtitle">We&apos;ll email you a link to choose a new one.</p>
      </div>
      <Suspense>
        <ForgotForm />
      </Suspense>
    </main>
    </PageTransition>
  );
}
