// Ids from the address (/api/turns/12/done) or a request body. Anything that isn't a whole
// number Postgres can store ("abc", "1.5", "99999999999") becomes null, so routes answer
// 404 / 400 instead of crashing with a server error.
export function parseId(value: unknown): number | null {
  const text = String(value ?? "");
  if (!/^\d{1,10}$/.test(text)) return null;
  const n = Number(text);
  return n > 0 && n <= 2_147_483_647 ? n : null;
}
