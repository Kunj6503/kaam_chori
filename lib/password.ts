// Passwords and emails. Passwords are stored only as a scrypt hash with a random salt.
import { scryptSync, randomBytes, timingSafeEqual } from "node:crypto";
import { MIN_PASSWORD } from "./password-rules";

// 8 to 128 characters (long passphrases welcome), and not only spaces
export function passwordProblem(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Password must be at least ${MIN_PASSWORD} characters`;
  if (password.length > 128) return "Password is too long";
  if (password.trim() === "") return "Password can't be only spaces";
  return null;
}

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString("hex");
  const hash = scryptSync(password, salt, 64).toString("hex");
  return `${salt}:${hash}`;
}

export function checkPassword(password: string, stored: string | null): boolean {
  if (!stored) return false;
  const [salt, hash] = stored.split(":");
  if (!salt || !hash) return false;
  const expected = Buffer.from(hash, "hex");
  if (expected.length !== 64) return false; // damaged hash: never let an empty compare pass
  const attempt = scryptSync(password, salt, expected.length);
  return timingSafeEqual(attempt, expected);
}

// " Neel@Gmail.com " → "neel@gmail.com"
export function normalizeEmail(email: unknown): string {
  return String(email ?? "").trim().toLowerCase();
}

export function isValidEmail(email: string): boolean {
  return email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}
