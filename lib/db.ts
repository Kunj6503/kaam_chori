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

// Several queries as ONE Postgres transaction: all of them happen, or none.
// Build each query with `sql` above, e.g. transaction([sql`...`, sql`...`]).
export function transaction(queries: ReturnType<typeof sql>[]) {
  return connect().transaction(queries);
}

// Keys for pg_advisory_xact_lock(key, id): one request at a time per key, until its transaction ends.
// Used to make "check, then write" steps safe when two requests arrive together.
export const LOCK = {
  rotationOrder: 1, // adding, moving and restoring housemates (their positions)
  swapRequests: 2, //  open swap requests for one week (id = turn id)
  links: 3, //         invite / reset links for one person (id = member id)
  forgive: 4, //       forgiving a penalty week (id = turn id)
} as const;
