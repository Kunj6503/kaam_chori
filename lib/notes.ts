// Shared checks for the anonymous board
export const MAX_LENGTH = 1000;

export function cleanText(value: unknown): string | null {
  const text = String(value ?? "").trim();
  if (text.length === 0 || text.length > MAX_LENGTH) return null;
  return text;
}
