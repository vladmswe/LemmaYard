// Account rules for Google sign-in (docs/specs/google-sign-in.md, AC-GSI-5/6).
// LemmaYard never verifies emails at password registration, so an identity is
// never linked to an existing account because the emails match: only a
// signed-in user can link (rule b). Otherwise a matching email stops the
// sign-in (rule c).
import { and, eq, like } from "drizzle-orm";

import { firstFreeUsername, usernameBaseFromEmail, usernameCandidate } from "@/lib/auth/username";
import { getDb } from "@/server/db";
import { userIdentities, users } from "@/server/db/schema";

import { uniqueViolation } from "../users";

import type { GoogleIdentity } from "./oidc";

export type GoogleSignInOutcome =
  /** Rule a: the identity is linked; sign in as its user. */
  | { kind: "login"; userId: string }
  /** Rule d: a new account was created and linked. */
  | { kind: "created"; userId: string; username: string }
  /** Rule b: linked to the signed-in user (or it already was). */
  | { kind: "linked"; userId: string }
  /** Rule b: this Google account belongs to another user. */
  | { kind: "linked_elsewhere" }
  /** Rule c: an account with this email exists and is not linked. */
  | { kind: "email_exists" };

const PROVIDER = "google";
const CREATE_ATTEMPTS = 8;
/** After this many numbered tries, fall back to a random numeric suffix. */
const SEQUENTIAL_ATTEMPTS = 3;
const TAKEN_SCAN_LIMIT = 2000;

async function identityOwner(subject: string): Promise<string | null> {
  const [row] = await getDb()
    .select({ userId: userIdentities.userId })
    .from(userIdentities)
    .where(and(eq(userIdentities.provider, PROVIDER), eq(userIdentities.subject, subject)))
    .limit(1);
  return row?.userId ?? null;
}

/** Whether the user has a Google identity (profile page, AC-GSI-12). */
export async function hasGoogleIdentity(userId: string): Promise<boolean> {
  const [row] = await getDb()
    .select({ id: userIdentities.id })
    .from(userIdentities)
    .where(and(eq(userIdentities.userId, userId), eq(userIdentities.provider, PROVIDER)))
    .limit(1);
  return Boolean(row);
}

async function linkToUser(identity: GoogleIdentity, userId: string): Promise<GoogleSignInOutcome> {
  const owner = await identityOwner(identity.subject);
  if (owner) return owner === userId ? { kind: "linked", userId } : { kind: "linked_elsewhere" };
  const inserted = await getDb()
    .insert(userIdentities)
    .values({ userId, provider: PROVIDER, subject: identity.subject, email: identity.email })
    .onConflictDoNothing({ target: [userIdentities.provider, userIdentities.subject] })
    .returning({ id: userIdentities.id });
  if (inserted.length > 0) return { kind: "linked", userId };
  // Lost a race with another link of the same Google account.
  const winner = await identityOwner(identity.subject);
  return winner === userId ? { kind: "linked", userId } : { kind: "linked_elsewhere" };
}

async function takenUsernames(base: string): Promise<Set<string>> {
  // `base` holds only [a-z0-9_]; `_` is a LIKE wildcard, so escape it.
  const pattern = `${base.slice(0, 15).replace(/_/g, "\\_")}%`;
  const rows = await getDb()
    .select({ username: users.username })
    .from(users)
    .where(like(users.username, pattern))
    .limit(TAKEN_SCAN_LIMIT);
  return new Set(rows.map((r) => r.username));
}

function randomCandidate(base: string): string {
  return usernameCandidate(base, 1000 + Math.floor(Math.random() * 9_000_000));
}

async function createWithIdentity(identity: GoogleIdentity): Promise<GoogleSignInOutcome> {
  const base = usernameBaseFromEmail(identity.email);
  for (let attempt = 0; attempt < CREATE_ATTEMPTS; attempt += 1) {
    const username =
      attempt < SEQUENTIAL_ATTEMPTS
        ? (firstFreeUsername(base, await takenUsernames(base)) ?? randomCandidate(base))
        : randomCandidate(base);
    try {
      const userId = await getDb().transaction(async (tx) => {
        const [user] = await tx
          .insert(users)
          .values({ email: identity.email, username, passwordHash: null })
          .returning({ id: users.id });
        await tx
          .insert(userIdentities)
          .values({ userId: user.id, provider: PROVIDER, subject: identity.subject, email: identity.email });
        return user.id;
      });
      return { kind: "created", userId, username };
    } catch (error) {
      const constraint = uniqueViolation(error);
      if (constraint === null) throw error;
      if (constraint.includes("username")) continue; // someone took the name meanwhile
      // Email or identity: a concurrent callback for the same Google account
      // may have created it (then sign in), else the email is someone else's.
      const owner = await identityOwner(identity.subject);
      if (owner) return { kind: "login", userId: owner };
      if (constraint.includes("email")) return { kind: "email_exists" };
      throw error;
    }
  }
  throw new Error("could not find a free username");
}

/**
 * Applies the account rules. `linkUserId` is the signed-in user who started
 * the flow to link Google (rule b), or null for a sign-in / sign-up.
 */
export async function resolveGoogleSignIn(
  identity: GoogleIdentity,
  linkUserId: string | null,
): Promise<GoogleSignInOutcome> {
  if (linkUserId) return linkToUser(identity, linkUserId);

  const owner = await identityOwner(identity.subject);
  if (owner) return { kind: "login", userId: owner };

  // Emails are stored lowercased (CHECK users_email_lowercase), so equality on
  // the lowercased Google email is a case-insensitive match.
  const [existing] = await getDb()
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, identity.email))
    .limit(1);
  if (existing) return { kind: "email_exists" };

  return createWithIdentity(identity);
}
