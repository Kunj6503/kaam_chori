// GET  /api/notes → the last 50 anonymous posts with their replies (no author anywhere)
// POST /api/notes  body: { kind: "request" | "feedback", body, turnId? }
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { prettyDate } from "@/lib/dates";
import { cleanText, MAX_LENGTH } from "@/lib/notes";
import { sendToMembers, sendToEveryone } from "@/lib/push";

export async function GET() {
  await connection();
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  // Only the day is shown (not the exact time), so timing can't give the writer away
  const notes = await sql`
    SELECT n.id, n.kind, n.body, n.resolved,
           (n.created_at AT TIME ZONE 'America/Toronto')::date::text AS created_day,
           t.week_start::text AS week_start, m.name AS week_name
    FROM notes n
    LEFT JOIN turns t ON t.id = n.turn_id
    LEFT JOIN members m ON m.id = t.member_id
    ORDER BY n.resolved, n.id DESC
    LIMIT 50`;
  const replies = await sql`
    SELECT id, note_id, body, (created_at AT TIME ZONE 'America/Toronto')::date::text AS created_day
    FROM note_replies
    WHERE note_id = ANY(${notes.map((n) => n.id)})
    ORDER BY id`;

  // Weeks you can give feedback on: the last 6 finished ones
  const weeks = await sql`
    SELECT t.id, t.week_start::text AS week_start, m.name
    FROM turns t JOIN members m ON m.id = t.member_id
    WHERE t.status IN ('done', 'late')
    ORDER BY t.week_start DESC LIMIT 6`;

  return Response.json({
    notes: notes.map((n) => ({ ...n, replies: replies.filter((r) => r.note_id === n.id) })),
    weeks,
  });
}

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const data = await request.json().catch(() => null);
  const kind = data?.kind;
  const body = cleanText(data?.body);
  if (kind !== "request" && kind !== "feedback") {
    return Response.json({ error: "Pick request or feedback" }, { status: 400 });
  }
  if (!body) {
    return Response.json({ error: `Write something (max ${MAX_LENGTH} characters)` }, { status: 400 });
  }

  type Week = { id: number; member_id: number; week_start: string };
  let week: Week | null = null;
  if (kind === "feedback") {
    const turnId = Number(data?.turnId);
    if (!Number.isSafeInteger(turnId) || turnId <= 0) {
      return Response.json({ error: "Pick which cleaning week" }, { status: 400 });
    }
    const rows = await sql`
      SELECT id, member_id, week_start::text AS week_start FROM turns
      WHERE id = ${turnId} AND status IN ('done', 'late')`;
    week = (rows[0] as Week | undefined) ?? null;
    if (!week) return Response.json({ error: "Pick which cleaning week" }, { status: 400 });
  }

  // Note: we never save me.id here. It's only used below to not notify the writer.
  const inserted = await sql`
    INSERT INTO notes (kind, body, turn_id) VALUES (${kind}, ${body}, ${week?.id ?? null})
    RETURNING id`;

  const preview = body.length > 80 ? body.slice(0, 80) + "…" : body;
  if (week) {
    if (week.member_id !== me.id) {
      await sendToMembers([week.member_id], {
        title: `💬 Anonymous feedback on your cleaning (${prettyDate(week.week_start)})`,
        body: preview,
      }, { anonymous: true, noteId: inserted[0].id });
    }
  } else {
    await sendToEveryone({ title: "💬 New anonymous request", body: preview }, me.id, { anonymous: true, noteId: inserted[0].id });
  }

  return Response.json({ note: { id: inserted[0].id } });
}
