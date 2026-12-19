// Messages shown after a Google sign-in round trip (docs/specs/google-sign-in.md,
// "Messages"). The callback redirects with a fixed code; pages map it to text,
// so nothing from the URL is ever rendered.

export const GOOGLE_ERROR_MESSAGES = {
  google_cancelled: "Google sign-in was cancelled.",
  google_failed: "Google sign-in failed. Try again or use your password.",
  google_expired: "Your Google sign-in expired or was interrupted. Try again.",
  google_unverified: "Your Google account's email address is not verified.",
  google_email_exists:
    "An account with this email already exists. Log in with your password, then use Continue with Google to link it.",
  google_rate_limited: "Too many sign-in attempts. Try again in a few minutes.",
} as const;

export type GoogleErrorCode = keyof typeof GOOGLE_ERROR_MESSAGES;

/** Statuses for a signed-in user who linked (or tried to link) Google, shown on the profile. */
export const GOOGLE_LINK_MESSAGES = {
  linked: "Google account linked. You can now log in with Google.",
  linked_elsewhere: "This Google account is already linked to another LemmaYard account.",
  ...GOOGLE_ERROR_MESSAGES,
} as const;

export type GoogleLinkStatus = keyof typeof GOOGLE_LINK_MESSAGES;

function lookup<T extends Record<string, string>>(table: T, value: unknown): T[keyof T] | null {
  const code = Array.isArray(value) ? value[0] : value;
  return typeof code === "string" && Object.hasOwn(table, code) ? table[code as keyof T] : null;
}

/** The message for a `?error=` search param, or null for anything unknown. */
export function googleErrorMessage(value: unknown): string | null {
  return lookup(GOOGLE_ERROR_MESSAGES, value);
}

/** The message for a `?google=` search param on the profile, or null. */
export function googleLinkMessage(value: unknown): string | null {
  return lookup(GOOGLE_LINK_MESSAGES, value);
}

/** Start URL of the flow, keeping a post-sign-in target. */
export function googleStartHref(next: string | null): string {
  return next ? `/api/auth/google/start?next=${encodeURIComponent(next)}` : "/api/auth/google/start";
}
