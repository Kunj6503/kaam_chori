// GET /api/avatar/:id?v=3 → that housemate's profile picture. Only for signed-in housemates.
// The ?v= number changes with every new picture, so the phone may keep each version forever.
import { sql } from "@/lib/db";
import { getSessionMember } from "@/lib/session";
import { parseId } from "@/lib/ids";

export async function GET(_request: Request, ctx: RouteContext<"/api/avatar/[id]">) {
  const me = await getSessionMember();
  if (!me) return new Response("Not logged in", { status: 401 });

  const id = parseId((await ctx.params).id);
  if (id === null) return new Response("Not found", { status: 404 });
  const rows = await sql`SELECT avatar FROM members WHERE id = ${Number(id)} AND avatar IS NOT NULL`;
  if (!rows[0]) return new Response("No picture", { status: 404 });

  return new Response(new Uint8Array(rows[0].avatar as Buffer), {
    headers: {
      "Content-Type": "image/webp",
      "Cache-Control": "private, max-age=31536000, immutable", // private: never kept by shared caches
      "X-Content-Type-Options": "nosniff",
    },
  });
}
