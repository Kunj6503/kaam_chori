// The updates feed for one person: messages for everyone (except ones they caused) and messages just for them.
import { sql } from "./db";

export async function unreadCount(memberId: number): Promise<number> {
  try {
    const rows = await sql`
      SELECT COUNT(*)::int AS count FROM activity a, members m
      WHERE m.id = ${memberId} AND a.id > m.last_seen_activity_id
        AND ((a.member_id IS NULL AND a.except_member_id IS DISTINCT FROM ${memberId}) OR a.member_id = ${memberId})`;
    return rows[0]?.count ?? 0;
  } catch {
    return 0; // table not created yet (run npm run db:setup)
  }
}
