// Browser helper for calling our API routes. Never throws: always returns ok + data or a readable error.
export type ApiResult<T = Record<string, unknown>> =
  | { ok: true; status: number; data: T }
  | { ok: false; status: number; error: string; data?: undefined };

export async function api<T = Record<string, unknown>>(
  path: string,
  options: { method?: string; body?: object } = {}
): Promise<ApiResult<T>> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: options.method ?? (options.body ? "POST" : "GET"),
      headers: options.body ? { "Content-Type": "application/json" } : undefined,
      body: options.body ? JSON.stringify(options.body) : undefined,
      cache: "no-store",
    });
  } catch {
    return { ok: false, status: 0, error: "No connection. Check your internet and try again." };
  }
  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    // not JSON (e.g. a server crash page)
  }
  if (!res.ok) {
    const message = (data as { error?: string } | null)?.error;
    return { ok: false, status: res.status, error: message ?? "Something went wrong on the server. Try again in a moment." };
  }
  if (!options.method && !options.body) cache.set(path, data); // remember GET answers (see peek)
  return { ok: true, status: res.status, data: data as T };
}

// The last answer each GET gave while the app has been open (memory only: a log out or reload
// clears it). Pages start from this, so they slide in already filled, then refresh in the background
// (specs/motion.md, Task 4). Only ever filled in the browser, so the server's first render is empty.
const cache = new Map<string, unknown>();

export function peek<T>(path: string): T | undefined {
  return cache.get(path) as T | undefined;
}

// Load pages' data ahead of time (e.g. from home), so the first visit is already filled too
export function prefetch(paths: string[]) {
  const run = () => paths.forEach((path) => { if (!cache.has(path)) api(path); });
  if ("requestIdleCallback" in window) requestIdleCallback(run, { timeout: 2000 });
  else setTimeout(run, 500);
}
