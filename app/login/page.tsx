"use client";

import PageTransition, { FORWARD } from "@/components/PageTransition";
import { useState } from "react";
import Link from "next/link";
import PasswordInput from "@/components/PasswordInput";
import { api } from "@/lib/client";

export default function LoginPage() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  async function logIn(event: React.FormEvent) {
    event.preventDefault();
    setError("");
    setBusy(true);
    const res = await api("/api/login", { body: { email, password } });
    setBusy(false);
    if (!res.ok) {
      setError(res.error);
      setPassword("");
      return;
    }
    // A full page load, not an in-app switch: nothing from a previous person stays in memory
    window.location.replace("/");
  }

  return (
    <PageTransition>
    <main className="page login-page">
      <div className="login-hero">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img className="app-mark" src="/brand-mark.svg" alt="Kaam Chori" width={72} height={72} />
        <h1 className="large-title">Kaam Chori</h1>
        <p className="subtitle">કામચોરી બંધ, સફાઈ ચાલુ. See whose week it is, and never miss your turn.</p>
      </div>

      <form onSubmit={logIn} className="section">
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
            <label className="field">
              Password
              <PasswordInput value={password} onChange={setPassword} autoComplete="current-password" />
            </label>
          </div>
        </div>
        {error && <p className="notice error" style={{ marginTop: 12 }}>{error}</p>}
        <button className="btn" type="submit" disabled={busy || !email.trim() || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </button>
        <div className="auth-links">
          <Link className="btn plain" transitionTypes={FORWARD} href={`/forgot${email.trim() ? `?email=${encodeURIComponent(email.trim())}` : ""}`}>
            Forgot password?
          </Link>
        </div>
        <p className="section-foot" style={{ textAlign: "center" }}>
          New here? Ask the admin to invite you. You&apos;ll get an email to choose your password.
        </p>
      </form>
    </main>
    </PageTransition>
  );
}
