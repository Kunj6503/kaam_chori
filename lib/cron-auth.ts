// Vercel sends "Authorization: Bearer <CRON_SECRET>" with every cron call.
// Anyone else calling the cron URLs gets 401.
export function isCronRequest(request: Request): boolean {
  const secret = process.env.CRON_SECRET;
  return !!secret && request.headers.get("authorization") === `Bearer ${secret}`;
}

// In development only, ?today=2026-12-07 pretends it's that day (for testing reminders)
export function testDay(request: Request): string | null {
  if (process.env.NODE_ENV === "production") return null;
  return new URL(request.url).searchParams.get("today");
}
