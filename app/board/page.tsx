"use client";

import PageTransition, { BACK } from "@/components/PageTransition";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { prettyDate } from "@/lib/dates";
import { api, peek } from "@/lib/client";

type Reply = { id: number; body: string; created_day: string };
type Note = {
  id: number;
  kind: "request" | "feedback";
  body: string;
  resolved: boolean;
  created_day: string;
  week_start: string | null;
  week_name: string | null;
  replies: Reply[];
};
type Week = { id: number; week_start: string; name: string };

export default function BoardPage() {
  const router = useRouter();
  // Start from the last answers (prefetched on home), so the page slides in already filled
  const [isAdmin, setIsAdmin] = useState(() => peek<{ member: { is_admin: boolean } }>("/api/me")?.member.is_admin ?? false);
  const [notes, setNotes] = useState<Note[]>(() => peek<{ notes: Note[] }>("/api/notes")?.notes ?? []);
  const [weeks, setWeeks] = useState<Week[]>(() => peek<{ weeks: Week[] }>("/api/notes")?.weeks ?? []);
  const [kind, setKind] = useState<"request" | "feedback">("request");
  const [turnId, setTurnId] = useState("");
  const [body, setBody] = useState("");
  const [replyText, setReplyText] = useState<Record<number, string>>({});
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    // api() never throws: no connection or a server error comes back as a readable message
    const meRes = await api<{ member: { is_admin: boolean } }>("/api/me");
    if (!meRes.ok) {
      if (meRes.status === 401) router.replace("/login");
      else setError(meRes.error);
      return;
    }
    setIsAdmin(meRes.data.member.is_admin);
    const res = await api<{ notes: Note[]; weeks: Week[] }>("/api/notes");
    if (!res.ok) {
      setError(res.error);
      return;
    }
    setNotes(res.data.notes);
    setWeeks(res.data.weeks);
  }, [router]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    load();
  }, [load]);

  async function send(path: string, method: string, payload?: object) {
    setBusy(true);
    setError("");
    const res = await api(path, { method, body: payload });
    setBusy(false); // always, even when the request failed, so the buttons come back
    if (!res.ok) {
      setError(res.error);
      return false;
    }
    await load();
    return true;
  }

  async function post(event: React.FormEvent) {
    event.preventDefault();
    const ok = await send("/api/notes", "POST", { kind, body, turnId: Number(turnId) || undefined });
    if (ok) {
      setBody("");
      setTurnId("");
    }
  }

  async function reply(noteId: number) {
    const ok = await send(`/api/notes/${noteId}/replies`, "POST", { body: replyText[noteId] ?? "" });
    if (ok) setReplyText({ ...replyText, [noteId]: "" });
  }

  function remove(noteId: number) {
    if (window.confirm("Remove this post for everyone? This can't be undone.")) {
      send(`/api/notes/${noteId}`, "DELETE");
    }
  }

  return (
    <PageTransition>
    <main className="page">
      <Link className="back" transitionTypes={BACK} href="/">‹ Cleaning</Link>
      <header className="topbar">
        <div>
          <h1 className="large-title">Board</h1>
          <p className="subtitle">Nobody can see who wrote a post or reply. Not even the admin.</p>
        </div>
      </header>

      {error && <p className="notice error" role="alert">{error}</p>}

      <form onSubmit={post} className="hero">
        {/* Two toggle buttons (only one is on), announced as pressed / not pressed */}
        <div className="segmented" role="group" aria-label="What are you posting?">
          <button type="button" aria-pressed={kind === "request"} className={kind === "request" ? "on" : ""} onClick={() => setKind("request")}>
            Request
          </button>
          <button type="button" aria-pressed={kind === "feedback"} className={kind === "feedback" ? "on" : ""} onClick={() => setKind("feedback")}>
            Cleaning feedback
          </button>
        </div>
        {kind === "feedback" && (
          <select className="input" value={turnId} onChange={(e) => setTurnId(e.target.value)} style={{ marginTop: 12 }}>
            <option value="">Which week?</option>
            {weeks.map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}, {prettyDate(w.week_start)}
              </option>
            ))}
          </select>
        )}
        <textarea
          className="input"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={1000}
          rows={3}
          style={{ marginTop: 12 }}
          placeholder={kind === "feedback" ? "The sink wasn't cleaned properly" : "Can we not leave dishes overnight?"}
        />
        <button className="btn" type="submit" disabled={busy || !body.trim() || (kind === "feedback" && !turnId)}>
          Post anonymously
        </button>
      </form>

      {notes.length === 0 && <p className="section-foot">No posts yet. Requests and feedback show up here.</p>}

      {notes.map((n) => (
        <article key={n.id} className={`note ${n.resolved ? "resolved" : ""}`}>
          <div className="note-meta">
            <span className={`chip ${n.kind === "feedback" ? "amber" : "accent"}`} style={{ marginLeft: 0 }}>
              {n.kind === "feedback" ? "Feedback" : "Request"}
            </span>
            {n.resolved && <span className="chip neutral">Sorted</span>}
            <span style={{ marginLeft: 8 }}>{prettyDate(n.created_day)}</span>
          </div>
          {n.week_start && <div className="note-meta" style={{ marginTop: 6 }}>About {n.week_name}&apos;s week of {prettyDate(n.week_start)}</div>}
          <p className="note-body">{n.body}</p>

          {n.replies.map((r) => (
            <p key={r.id} className="reply">
              {r.body}
              <small>{prettyDate(r.created_day)}</small>
            </p>
          ))}

          <div className="inline">
            <input
              className="input"
              value={replyText[n.id] ?? ""}
              onChange={(e) => setReplyText({ ...replyText, [n.id]: e.target.value })}
              maxLength={1000}
              placeholder="Reply anonymously"
            />
            <button className="btn small" disabled={busy || !(replyText[n.id] ?? "").trim()} onClick={() => reply(n.id)}>
              Reply
            </button>
          </div>
          <div className="note-actions">
            <button className="link" disabled={busy} onClick={() => send(`/api/notes/${n.id}/resolve`, "POST", { resolved: !n.resolved })}>
              {n.resolved ? "Reopen" : "Mark as sorted"}
            </button>
            {isAdmin && (
              <button className="link danger" disabled={busy} onClick={() => remove(n.id)}>
                Remove
              </button>
            )}
          </div>
        </article>
      ))}
    </main>
    </PageTransition>
  );
}
