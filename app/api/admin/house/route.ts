// GET  /api/admin/house → the house settings (admin only)
// POST /api/admin/house  body: { address } → change the address shown on the home screen
import { connection } from "next/server";
import { requireAdmin } from "@/lib/admin";
import { getAddress, setAddress } from "@/lib/house";

export async function GET() {
  await connection();
  const me = await requireAdmin();
  if (me instanceof Response) return me;
  return Response.json({ address: await getAddress() });
}

export async function POST(request: Request) {
  const me = await requireAdmin();
  if (me instanceof Response) return me;

  const body = await request.json().catch(() => null);
  const address = String(body?.address ?? "").trim();
  if (address.length < 3 || address.length > 120) {
    return Response.json({ error: "Address must be 3 to 120 characters" }, { status: 400 });
  }
  await setAddress(address);
  return Response.json({ address });
}
