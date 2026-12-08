// POST /api/swaps  body: { turnId, toMemberId } → ask someone to take this week.
// If they accept, they clean this week and the asker takes their next turn.
// Admin only: add "now": true to swap straight away without asking (e.g. when someone asked in person).
import { sql, transaction, LOCK } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { todayInHouse, prettyDate } from "@/lib/dates";
import { getPhase, type TurnStatus } from "@/lib/rotation";
import { sendToMembers } from "@/lib/push";
import { applySwap, SWAP_PHASES } from "@/lib/swaps";
import { parseId } from "@/lib/ids";

export async function POST(request: Request) {
  const me = await getSessionMember();
  if (!me) return Response.json({ error: "Not logged in" }, { status: 401 });

  const body = await request.json().catch(() => null);
  const turnId = parseId(body?.turnId);
  const toMemberId = parseId(body?.toMemberId);
  if (turnId === null || toMemberId === null) {
    return Response.json({ error: "Pick who to swap with" }, { status: 400 });
  }

  const rows = await sql`
    SELECT t.id, t.member_id, t.week_start::text AS week_start, t.status, t.extended_until::text AS extended_until, t.kind, m.name
    FROM turns t JOIN members m ON m.id = t.member_id WHERE t.id = ${turnId}`;
  const turn = rows[0] as
    | { id: number; member_id: number; week_start: string; status: TurnStatus; extended_until: string | null; kind: string; name: string }
    | undefined;
  if (!turn) return Response.json({ error: "Turn not found" }, { status: 404 });
  if (turn.member_id !== me.id && !me.is_admin) {
    return Response.json({ error: `Only ${turn.name} (or the admin) can swap this week` }, { status: 403 });
  }
  if (turn.kind === "penalty") {
    return Response.json({ error: "Penalty weeks can't be swapped" }, { status: 400 });
  }
  if (!SWAP_PHASES.includes(getPhase(turn, todayInHouse()))) {
    return Response.json({ error: "This week can't be swapped anymore" }, { status: 400 });
  }
  if (toMemberId === turn.member_id) {
    return Response.json({ error: "Pick someone else" }, { status: 400 });
  }

  const target = (await sql`SELECT id, name FROM members WHERE id = ${toMemberId} AND active`)[0];
  if (!target) return Response.json({ error: "Housemate not found" }, { status: 404 });

  if (body?.now === true) {
    if (!me.is_admin) return Response.json({ error: "Only the admin can swap without asking" }, { status: 403 });
    const ok = await applySwap(turn.id, turn.member_id, target.id);
    if (!ok) return Response.json({ error: "This week has already changed" }, { status: 409 });
    return Response.json({ swapped: { to_name: target.name } });
  }

  // Only one open request per week: replace any older one. Locked per week and done in one
  // transaction, so two requests sent at the same moment can't both stay open.
  const results = await transaction([
    sql`SELECT pg_advisory_xact_lock(${LOCK.swapRequests}, ${turn.id})`,
    sql`UPDATE swap_requests SET status = 'cancelled' WHERE turn_id = ${turn.id} AND status = 'pending'`,
    sql`
      INSERT INTO swap_requests (turn_id, from_member_id, to_member_id)
      VALUES (${turn.id}, ${turn.member_id}, ${target.id})
      RETURNING id`,
  ]);
  const inserted = results[2] as { id: number }[];

  await sendToMembers([target.id], {
    title: `🔁 ${turn.name} asks you to swap`,
    body: `Can you clean the week of ${prettyDate(turn.week_start)}? ${turn.name} will take your next turn. Open the app to accept.`,
  });

  return Response.json({ request: { id: inserted[0].id, to_name: target.name } });
}
