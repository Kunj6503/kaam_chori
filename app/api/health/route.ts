// GET /api/health → is the app up and can it reach the database? (for uptime monitoring)
import { connection } from "next/server";
import { sql } from "@/lib/db";

export async function GET() {
  await connection();
  try {
    await sql`SELECT 1`;
    return Response.json({ ok: true, database: "up", time: new Date().toISOString() });
  } catch {
    return Response.json({ ok: false, database: "down" }, { status: 503 });
  }
}
