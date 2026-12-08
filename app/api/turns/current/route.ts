// GET /api/turns/current (signed in) → this week's turn, last week's, the next 3 weeks, and open swap requests
import { connection } from "next/server";
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { todayInHouse, deadlineFor, latestExtension } from "@/lib/dates";
import { closeOverdueTurns, openPaybacks } from "@/lib/turns";
import { checklistFor } from "@/lib/checklist";
import { getAddress } from "@/lib/house";
import { getPhase, previewSchedule, type Member, type TurnStatus } from "@/lib/rotation";

type TurnRow = {
  id: number;
  week_start: string;
  kind: "regular" | "penalty";
  status: TurnStatus;
  extended_until: string | null;
  swapped: boolean;
  done_at: string | null;
  member_id: number;
  slot_member_id: number;
  swap_from_id: number | null;
  swap_from_name: string | null;
  excused: boolean;
  name: string;
  slot_name: string;
};

export async function GET() {
  await connection(); // always read fresh data, never a copy saved at build time
  // Signed-in housemates only: this has the address, names and the whole schedule
  if (!(await getSessionMember())) return Response.json({ error: "Not logged in" }, { status: 401 });
  try {
    // First close any week that ended without being done (normally the daily job does this)
    await closeOverdueTurns(todayInHouse());

    // The 2 most recent turns: [0] = current, [1] = the one before
    const turns = (await sql`
      SELECT t.id, t.week_start::text AS week_start, t.kind, t.status, t.extended_until::text AS extended_until, t.swapped, t.done_at,
             t.member_id, t.slot_member_id, t.excused, m.name, s.name AS slot_name,
             CASE WHEN p.used_turn_id IS NULL AND f.active THEN p.member_id END AS swap_from_id,
             CASE WHEN p.used_turn_id IS NULL AND f.active THEN f.name END AS swap_from_name
      FROM turns t
      JOIN members m ON m.id = t.member_id
      JOIN members s ON s.id = t.slot_member_id
      LEFT JOIN paybacks p ON p.id = t.swap_payback_id
      LEFT JOIN members f ON f.id = p.member_id
      ORDER BY t.week_start DESC
      LIMIT 2`) as TurnRow[];

    if (turns.length === 0) {
      return Response.json({ error: "No turns yet. Run npm run db:setup" }, { status: 404 });
    }

    const members = (await sql`
      SELECT id, name, position, penalty_weeks_owed, active FROM members ORDER BY position`) as Member[];

    const today = todayInHouse();

    // Add the deadline and phase to a turn before sending it
    function describe(turn: TurnRow) {
      return {
        id: turn.id,
        member_id: turn.member_id,
        name: turn.name,
        slot_name: turn.slot_name,
        week_start: turn.week_start,
        deadline: deadlineFor(turn.week_start, turn.extended_until),
        kind: turn.kind,
        status: turn.status,
        extended: turn.extended_until !== null,
        extended_until: turn.extended_until,
        latest_extension: latestExtension(turn.week_start),
        swapped: turn.swapped,
        swap_from_id: turn.swap_from_id, // set when this week's swap can be undone
        swap_from_name: turn.swap_from_name,
        excused: turn.excused,
        done_at: turn.done_at,
        phase: getPhase(turn, today),
      };
    }

    const current = turns[0];
    const previous = turns[1] ?? null;
    // 16 weeks ahead for the calendar's stack view (the Next up list shows the first 3)
    const upcoming = previewSchedule(members, current, await openPaybacks(), current.week_start, 16);

    // Pending swap requests for the current week
    const swapRequests = await sql`
      SELECT r.id, r.turn_id, r.from_member_id, f.name AS from_name, r.to_member_id, t2.name AS to_name
      FROM swap_requests r
      JOIN members f ON f.id = r.from_member_id
      JOIN members t2 ON t2.id = r.to_member_id
      WHERE r.status = 'pending' AND r.turn_id = ${current.id}
      ORDER BY r.created_at`;

    return Response.json({
      today,
      current: describe(current),
      previous: previous ? describe(previous) : null,
      upcoming,
      checklist: checklistFor(current.name), // tasks to tick before "Done"
      address: await getAddress(),
      members: members.filter((m) => m.active).map((m) => ({ id: m.id, name: m.name })),
      swapRequests,
    });
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Could not load this week's turn" }, { status: 500 });
  }
}
