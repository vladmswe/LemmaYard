// Google OpenID Connect, authorization code flow with PKCE (docs/specs/google-sign-in.md).
// No library beyond `jose`: build the authorization URL, exchange the code
// server-side, verify the ID token. Nothing here logs; callers log fixed
// reasons only (AC-GSI-10).
import { createHash, randomBytes } from "node:crypto";

import { createRemoteJWKSet, jwtVerify, type JWTVerifyGetKey } from "jose";
import { z } from "zod";

import { getEnv, type Env } from "@/server/env";

export const GOOGLE_ISSUERS = ["https://accounts.google.com", "accounts.google.com"];
const GOOGLE_AUTHORIZATION_ENDPOINT = "https://accounts.google.com/o/oauth2/v2/auth";
const GOOGLE_TOKEN_ENDPOINT = "https://oauth2.googleapis.com/token";
const GOOGLE_JWKS_URI = "https://www.googleapis.com/oauth2/v3/certs";

export const GOOGLE_SCOPES = "openid email profile";
export const CALLBACK_PATH = "/api/auth/google/callback";
const CLOCK_TOLERANCE_SEC = 30;
const TOKEN_TIMEOUT_MS = 10_000;

export type GoogleConfig = {
  clientId: string;
  clientSecret: string;
  issuers: string[];
  authorizationEndpoint: string;
  tokenEndpoint: string;
  jwksUri: string;
  redirectUri: string;
};

/** Google sign-in settings, or null when it is not configured (AC-GSI-1). */
export function googleConfig(
  env: Pick<Env, "GOOGLE_CLIENT_ID" | "GOOGLE_CLIENT_SECRET" | "GOOGLE_OIDC_BASE_URL" | "AUTH_URL"> = getEnv(),
): GoogleConfig | null {
  if (!env.GOOGLE_CLIENT_ID || !env.GOOGLE_CLIENT_SECRET) return null;
  const redirectUri = `${new URL(env.AUTH_URL).origin}${CALLBACK_PATH}`;
  // Test-only fake issuer (AC-GSI-13); env.ts rejects it in production.
  const base = env.GOOGLE_OIDC_BASE_URL?.replace(/\/+$/, "");
  return {
    clientId: env.GOOGLE_CLIENT_ID,
    clientSecret: env.GOOGLE_CLIENT_SECRET,
    issuers: base ? [base] : GOOGLE_ISSUERS,
    authorizationEndpoint: base ? `${base}/authorize` : GOOGLE_AUTHORIZATION_ENDPOINT,
    tokenEndpoint: base ? `${base}/token` : GOOGLE_TOKEN_ENDPOINT,
    jwksUri: base ? `${base}/jwks` : GOOGLE_JWKS_URI,
    redirectUri,
  };
}

export function isGoogleSignInEnabled(): boolean {
  return googleConfig() !== null;
}

const randomToken = (bytes: number) => randomBytes(bytes).toString("base64url");

/** Fresh state, nonce and PKCE verifier (32 random bytes each, base64url). */
export function newFlowSecrets(): { state: string; nonce: string; verifier: string } {
  return { state: randomToken(32), nonce: randomToken(32), verifier: randomToken(32) };
}

/** RFC 7636 S256 challenge of a verifier. */
export function pkceChallenge(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

export function authorizationUrl(
  config: GoogleConfig,
  flow: { state: string; nonce: string; verifier: string },
): string {
  const url = new URL(config.authorizationEndpoint);
  url.search = new URLSearchParams({
    response_type: "code",
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    scope: GOOGLE_SCOPES,
    state: flow.state,
    nonce: flow.nonce,
    code_challenge: pkceChallenge(flow.verifier),
    code_challenge_method: "S256",
    // Always show the account chooser, so "use another account" is one click.
    prompt: "select_account",
  }).toString();
  return url.toString();
}

/** Why an exchange or verification failed: a fixed reason, safe to log (no values). */
export class GoogleAuthError extends Error {
  constructor(
    readonly reason:
      | "token_http"
      | "token_network"
      | "token_response"
      | "id_token_invalid"
      | "id_token_claims"
      | "nonce_mismatch"
      | "email_unverified",
    readonly status?: number,
  ) {
    super(`google sign-in failed: ${reason}${status ? ` (${status})` : ""}`);
    this.name = "GoogleAuthError";
  }
}

const tokenResponseSchema = z.object({
  id_token: z.string().min(1).max(16_384),
  token_type: z.string().optional(),
});

/** Exchanges the authorization code for an ID token (client_secret_post + PKCE verifier). */
export async function exchangeCode(
  config: GoogleConfig,
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<string> {
  let response: Response;
  try {
    response = await fetchImpl(config.tokenEndpoint, {
      method: "POST",
      headers: { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" },
      body: new URLSearchParams({
        grant_type: "authorization_code",
        code,
        redirect_uri: config.redirectUri,
        client_id: config.clientId,
        client_secret: config.clientSecret,
        code_verifier: verifier,
      }),
      redirect: "error",
      cache: "no-store",
      signal: AbortSignal.timeout(TOKEN_TIMEOUT_MS),
    });
  } catch {
    throw new GoogleAuthError("token_network");
  }
  if (!response.ok) {
    // Drain without reading it into logs: the body may echo request values.
    await response.body?.cancel().catch(() => {});
    throw new GoogleAuthError("token_http", response.status);
  }
  const parsed = tokenResponseSchema.safeParse(await response.json().catch(() => null));
  if (!parsed.success) throw new GoogleAuthError("token_response");
  return parsed.data.id_token;
}

const idTokenClaimsSchema = z.object({
  sub: z.string().min(1).max(255),
  email: z.email().max(254),
  // Strictly the boolean true (AC-GSI-4): a missing or string value is not verified.
  email_verified: z.unknown().optional(),
  nonce: z.string().min(1),
});

export type GoogleIdentity = { subject: string; email: string };

const remoteKeySets = new Map<string, JWTVerifyGetKey>();

/** Google's (or the test issuer's) key set, fetched lazily and cached by jose per instance. */
export function remoteKeySet(jwksUri: string): JWTVerifyGetKey {
  let keys = remoteKeySets.get(jwksUri);
  if (!keys) {
    keys = createRemoteJWKSet(new URL(jwksUri), { timeoutDuration: 5000 });
    remoteKeySets.set(jwksUri, keys);
  }
  return keys;
}

/**
 * Verifies the ID token: RS256 signature against `keys`, issuer, audience,
 * exp / iat (30 s tolerance), nonce and email_verified === true. Returns the
 * subject and the lowercased email.
 */
export async function verifyIdToken(
  idToken: string,
  options: { keys: JWTVerifyGetKey; issuers: string[]; clientId: string; nonce: string },
): Promise<GoogleIdentity> {
  let payload: unknown;
  try {
    ({ payload } = await jwtVerify(idToken, options.keys, {
      algorithms: ["RS256"],
      issuer: options.issuers,
      audience: options.clientId,
      clockTolerance: CLOCK_TOLERANCE_SEC,
      requiredClaims: ["iss", "aud", "sub", "exp", "iat"],
      // Also rejects an `iat` in the future (beyond the tolerance).
      maxTokenAge: "10m",
    }));
  } catch {
    throw new GoogleAuthError("id_token_invalid");
  }
  const claims = idTokenClaimsSchema.safeParse(payload);
  if (!claims.success) throw new GoogleAuthError("id_token_claims");
  if (claims.data.nonce !== options.nonce) throw new GoogleAuthError("nonce_mismatch");
  if (claims.data.email_verified !== true) throw new GoogleAuthError("email_unverified");
  return { subject: claims.data.sub, email: claims.data.email.toLowerCase() };
}
