"use client";
// "Invite housemates" (admin's Settings only): everyone who hasn't joined yet, with Send invite.
// The link is a random one-time code: it says nothing about the admin and can never sign in as the admin
// (the server refuses to invite the admin account, and only the admin can call these routes).

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/client";

type Member = { id: number; name: string; is_admin: boolean; active: boolean; email: string | null; joined: boolean; invited: boolean };
type Sent = { id: number; link: string; emailed: boolean };

export default function InviteHousemates() {
  const [members, setMembers] = useState<Member[] | null>(null);
  const [emails, setEmails] = useState<Record<number, string>>({});
  const [sent, setSent] = useState<Sent | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<number | null>(null);

  const load = useCallback(async () => {
    const res = await api<{ members: Member[] }>("/api/admin/members");
    if (!res.ok) return setError(res.error);
    setMembers(res.data.members);
    setEmails((prev) => {
      const next = { ...prev };
      for (const m of res.data.members) if (next[m.id] === undefined) next[m.id] = m.email ?? "";
      return next;
    });
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function invite(m: Member) {
    setError("");
    setSent(null);
    setBusy(m.id);
    const res = await api<{ link: string; emailed: boolean }>(`/api/admin/members/${m.id}/invite`, { body: { email: emails[m.id] } });
    setBusy(null);
    if (!res.ok) return setError(res.error);
    setSent({ id: m.id, ...res.data });
    load();
  }

  async function share(link: string) {
    try {
      if (navigator.share) await navigator.share({ title: "House Cleaning invite", url: link });
      else await navigator.clipboard.writeText(link);
    } catch {
      // share sheet closed
    }
  }

  if (!members) return error ? <div className="row-block"><p className="section-foot">{error}</p></div> : null;
  const waiting = members.filter((m) => m.active && !m.is_admin && !m.joined);

  return (
    <>
      {waiting.length === 0 && (
        <div className="row">
          <span className="row-icon">✅</span>
          <span className="row-main row-title">Everyone has joined</span>
        </div>
      )}
      {waiting.map((m) => (
        <div key={m.id} className="row-block">
          <div className="row-title">
            {m.name}
            <span className={`chip ${m.invited ? "amber" : "rose"}`}>{m.invited ? "Invited" : "Not invited"}</span>
          </div>
          <div className="inline">
            <input
              className="input"
              type="email"
              inputMode="email"
              autoCapitalize="none"
              autoCorrect="off"
              placeholder="their@email.com"
              aria-label={`${m.name}'s email`}
              value={emails[m.id] ?? ""}
              onChange={(e) => setEmails({ ...emails, [m.id]: e.target.value })}
            />
            <button className="btn small" disabled={busy !== null || !(emails[m.id] ?? "").includes("@")} onClick={() => invite(m)}>
              {busy === m.id ? "Sending…" : m.invited ? "Resend" : "Send invite"}
            </button>
          </div>
          {sent?.id === m.id && (
            <div className="row-sub" style={{ marginTop: 8 }}>
              {sent.emailed ? `Emailed to ${emails[m.id]}. ` : "Email isn't set up, so send the link yourself. "}
              <button className="link" onClick={() => share(sent.link)}>Share link</button>
            </div>
          )}
        </div>
      ))}
      {error && <div className="row-block"><p className="notice error" style={{ margin: 0 }}>{error}</p></div>}
    </>
  );
}
