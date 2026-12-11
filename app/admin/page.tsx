"use client";

import PageTransition, { BACK } from "@/components/PageTransition";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import Avatar from "@/components/Avatar";
import { useRouter } from "next/navigation";
import { api, peek } from "@/lib/client";

type Member = {
  id: number;
  name: string;
  position: number;
  is_admin: boolean;
  active: boolean;
  email: string | null;
  joined: boolean; //  has set a password
  invited: boolean; // has an invite link that still works
  penalty_weeks_owed: number;
};

type InviteResult = { link: string; emailed: boolean };

export default function AdminPage() {
  const router = useRouter();
  // Start from the last answers (prefetched from Settings), so the page slides in already filled
  const [members, setMembers] = useState<Member[]>(() => peek<{ members: Member[] }>("/api/admin/members")?.members ?? []);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [lastInvite, setLastInvite] = useState<(InviteResult & { name: string }) | null>(null);
  const [address, setAddress] = useState(() => peek<{ address: string }>("/api/admin/house")?.address ?? "");
  const [savedAddress, setSavedAddress] = useState(() => peek<{ address: string }>("/api/admin/house")?.address ?? "");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // api() never throws: no connection or a server error comes back as a readable message
    const res = await api<{ members: Member[] }>("/api/admin/members");
    if (!res.ok) {
      if (res.status === 401) return router.replace("/login");
      if (res.status === 403) return router.replace("/");
      return setError(res.error);
    }
    setMembers(res.data.members);
    const house = await api<{ address: string }>("/api/admin/house");
    if (house.ok) {
      setAddress(house.data.address);
      setSavedAddress(house.data.address);
    }
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function send(path: string, body: object, success: string) {
    setBusy(true);
    setError("");
    setMessage("");
    setLastInvite(null);
    const res = await api<InviteResult & { takenBy?: string | null }>(path, { body });
    setBusy(false); // always, even when the request failed, so the buttons come back
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    const data = res.data;
    setMessage(data.takenBy ? `${success} ${data.takenBy} is on duty this week now.` : success);
    await load();
    return data;
  }

  // After an invite: show the link too, in case the email doesn't arrive (or email isn't set up)
  function showInvite(name: string, data: InviteResult) {
    setLastInvite({ ...data, name });
    setMessage(data.emailed ? `Invite emailed to ${name}.` : `Email isn't set up, so send ${name} this link yourself.`);
  }

  async function add(event: React.FormEvent) {
    event.preventDefault();
    const added = name.trim();
    const data = await send("/api/admin/members", { name, email }, "");
    if (data) {
      setName("");
      setEmail("");
      showInvite(added, data);
    }
  }

  async function copyLink() {
    if (!lastInvite) return;
    try {
      if (navigator.share) await navigator.share({ title: "House Cleaning invite", url: lastInvite.link });
      else await navigator.clipboard.writeText(lastInvite.link);
    } catch {
      // share sheet closed: nothing to do
    }
  }

  function remove(member: Member) {
    if (window.confirm(`Remove ${member.name}? They'll be logged out and skipped in the rotation. You can restore them later.`)) {
      send(`/api/admin/members/${member.id}/remove`, {}, `${member.name} removed.`);
    }
  }

  const active = members.filter((m) => m.active);
  const movedOut = members.filter((m) => !m.active);

  return (
    <PageTransition>
    <main className="page">
      <Link className="back" transitionTypes={BACK} href="/settings">‹ Settings</Link>
      <header className="topbar">
        <div>
          <h1 className="large-title">House settings</h1>
          <p className="subtitle">Only you can see this page.</p>
        </div>
      </header>

      {message && <p className="notice success">{message}</p>}
      {error && <p className="notice error">{error}</p>}

      {lastInvite && (
        <div className="notice success" style={{ wordBreak: "break-all" }}>
          <div style={{ fontSize: 13, opacity: 0.8 }}>Invite link for {lastInvite.name} (works once, 7 days):</div>
          <div style={{ margin: "6px 0" }}>{lastInvite.link}</div>
          <button className="btn small" onClick={copyLink}>Share / copy link</button>
        </div>
      )}

      <form
        className="section"
        style={{ marginTop: 6 }}
        onSubmit={async (e) => {
          e.preventDefault();
          if (await send("/api/admin/house", { address }, "Address updated.")) setSavedAddress(address.trim());
        }}
      >
        <h3 className="section-title">Address</h3>
        <div className="group">
          <div className="row-block">
            <input className="input" style={{ marginTop: 0 }} value={address} maxLength={120} onChange={(e) => setAddress(e.target.value)} aria-label="House address" />
            {address.trim() !== savedAddress && (
              <button className="btn" type="submit" disabled={busy || address.trim().length < 3}>
                Save address
              </button>
            )}
          </div>
        </div>
        <p className="section-foot">Shown at the top of everyone&apos;s home screen after they sign in.</p>
      </form>

      <section className="section">
        <h3 className="section-title">Rotation order</h3>
        <div className="group">
          {active.map((m, i) => (
            <div key={m.id} className="row-block">
              <div className="inline" style={{ marginTop: 0 }}>
                <Avatar id={m.id} name={m.name} className="avatar" />
                <div className="row-main">
                  <div className="row-title">
                    {m.name}
                    {m.is_admin && <span className="chip accent">Admin</span>}
                    {!m.joined && !m.is_admin && <span className={`chip ${m.invited ? "amber" : "rose"}`}>{m.invited ? "Invited" : "Not invited"}</span>}
                    {m.penalty_weeks_owed > 0 && <span className="chip rose">Owes {m.penalty_weeks_owed}</span>}
                  </div>
                  <div className="row-sub">{m.email ?? "No email yet"}</div>
                </div>
                <div className="order-btns">
                  <button
                    className="icon-btn"
                    aria-label={`Move ${m.name} up`}
                    disabled={busy || i === 0}
                    onClick={() => send(`/api/admin/members/${m.id}/move`, { direction: "up" }, "Order updated.")}
                  >
                    ↑
                  </button>
                  <button
                    className="icon-btn"
                    aria-label={`Move ${m.name} down`}
                    disabled={busy || i === active.length - 1}
                    onClick={() => send(`/api/admin/members/${m.id}/move`, { direction: "down" }, "Order updated.")}
                  >
                    ↓
                  </button>
                </div>
              </div>
              <div className="note-actions" style={{ marginTop: 8, paddingLeft: 48 }}>
                {!m.is_admin && (
                  <button className="link danger" disabled={busy} onClick={() => remove(m)}>
                    Remove
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
        <p className="section-foot">The rotation runs top to bottom, then starts again. Send or resend invites from Settings › Invite housemates.</p>
      </section>

      <form onSubmit={add} className="section">
        <h3 className="section-title">Add a housemate</h3>
        <div className="group">
          <div className="row-block">
            <label className="field" style={{ marginTop: 0 }}>
              Name
              <input className="input" value={name} onChange={(e) => setName(e.target.value)} maxLength={30} />
            </label>
            <label className="field">
              Email
              <input className="input" type="email" inputMode="email" autoCapitalize="none" autoCorrect="off" value={email} onChange={(e) => setEmail(e.target.value)} maxLength={254} />
            </label>
            <button className="btn" type="submit" disabled={busy || !name.trim() || !email.includes("@")}>
              Add and send invite
            </button>
          </div>
        </div>
        <p className="section-foot">New housemates join at the end of the order. They get an email to choose their password.</p>
      </form>

      {movedOut.length > 0 && (
        <section className="section">
          <h3 className="section-title">Moved out</h3>
          <div className="group">
            {movedOut.map((m) => (
              <div key={m.id} className="row">
                <span className="row-main row-title muted">{m.name}</span>
                <button
                  className="link"
                  disabled={busy}
                  onClick={() => send(`/api/admin/members/${m.id}/restore`, {}, `${m.name} is back, at the end of the rotation.`)}
                >
                  Restore
                </button>
              </div>
            ))}
          </div>
          <p className="section-foot">Restoring keeps their history and their old email and password.</p>
        </section>
      )}
    </main>
    </PageTransition>
  );
}
