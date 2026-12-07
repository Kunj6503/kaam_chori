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
  return { ok: true, status: res.status, data: data as T };
}
