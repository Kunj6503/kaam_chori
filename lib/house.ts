// House details. The address is stored in the `settings` table so the admin can change it in the app.
import { sql } from "./db";

export const DEFAULT_ADDRESS = "3-865 Lasalle Blvd, Sudbury";

export async function getAddress(): Promise<string> {
  const rows = await sql`SELECT value FROM settings WHERE key = 'address'`;
  return rows[0]?.value ?? DEFAULT_ADDRESS;
}

export async function setAddress(address: string) {
  await sql`
    INSERT INTO settings (key, value) VALUES ('address', ${address})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value`;
}
