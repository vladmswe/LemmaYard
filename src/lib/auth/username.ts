import { USERNAME_PATTERN } from "./schemas";

const MAX = 20;
const MIN = 3;
const FALLBACK = "user";

/**
 * Username base for an account created from an email (Google sign-in,
 * AC-GSI-6): the local part, lowercased, every character outside [a-z0-9_]
 * replaced by `_`, repeated and edge underscores removed, cut to 20
 * characters and padded to 3. Always matches USERNAME_PATTERN.
 */
export function usernameBaseFromEmail(email: string): string {
  const local = email.split("@")[0] ?? "";
  let base = local
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, "_")
    .replace(/_+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, MAX)
    .replace(/_+$/, "");
  if (base.length === 0) base = FALLBACK;
  if (base.length < MIN) base = `${base}_${FALLBACK}`.slice(0, MAX);
  return USERNAME_PATTERN.test(base) ? base : FALLBACK;
}

/**
 * The n-th candidate for `base`: n = 1 is the base itself, then `base2`,
 * `base3`, … with the base shortened so the result stays within 20 characters.
 */
export function usernameCandidate(base: string, n: number): string {
  if (n <= 1) return base;
  const suffix = String(n);
  return `${base.slice(0, MAX - suffix.length)}${suffix}`;
}

/** The first candidate (from n = 1) that is not in `taken`, trying at most `limit` numbers. */
export function firstFreeUsername(base: string, taken: ReadonlySet<string>, limit = 10_000): string | null {
  for (let n = 1; n <= limit; n += 1) {
    const candidate = usernameCandidate(base, n);
    if (!taken.has(candidate)) return candidate;
  }
  return null;
}
