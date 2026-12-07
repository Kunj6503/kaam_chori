// GET /api/cron/morning: called by Vercel Cron once a day (see vercel.json)
import { connection } from "next/server";
import { todayInHouse } from "@/lib/dates";
import { runReminders } from "@/lib/reminders";
import { isCronRequest, testDay } from "@/lib/cron-auth";

export async function GET(request: Request) {
  await connection();
  if (!isCronRequest(request)) {
    return Response.json({ error: "Not allowed" }, { status: 401 });
  }
  try {
    const result = await runReminders("morning", testDay(request) ?? todayInHouse());
    return Response.json(result);
  } catch (error) {
    console.error(error);
    return Response.json({ error: "Reminder job failed" }, { status: 500 });
  }
}
