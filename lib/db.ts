// One shared database connection helper for all API routes.
import { neon, type NeonQueryFunction } from "@neondatabase/serverless";

// Connect on the first query, not when this file loads. `next build` loads every route to
// inspect it, and on Vercel the build may run before DATABASE_URL is available.
let client: NeonQueryFunction<false, false> | null = null;

function connect() {
  if (!client) {
    if (!process.env.DATABASE_URL) {
      throw new Error("DATABASE_URL is missing. Add it to .env.local (or Vercel → Settings → Environment Variables)");
    }
    client = neon(process.env.DATABASE_URL);
  }
  return client;
}

export const sql = ((strings: TemplateStringsArray, ...values: unknown[]) =>
  connect()(strings, ...values)) as NeonQueryFunction<false, false>;
