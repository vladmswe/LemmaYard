// Google sign-in (docs/specs/google-sign-in.md): ID-token verification against
// a locally generated key pair (AC-GSI-4), the authorization URL and PKCE
// (AC-GSI-2), the code exchange (AC-GSI-4), config and env rules (AC-GSI-1/13),
// flow tokens (AC-GSI-2/3), username derivation (AC-GSI-6) and messages.
import { createHash } from "node:crypto";

import { createLocalJWKSet } from "jose";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { googleErrorMessage, googleLinkMessage, googleStartHref } from "@/lib/auth/google";
import { firstFreeUsername, usernameBaseFromEmail, usernameCandidate } from "@/lib/auth/username";
import { USERNAME_PATTERN } from "@/lib/auth/schemas";
import {
  authorizationUrl,
  exchangeCode,
  GOOGLE_ISSUERS,
  GoogleAuthError,
  googleConfig,
  newFlowSecrets,
  pkceChallenge,
  verifyIdToken,
} from "@/server/auth/google/oidc";
import { parseEnv } from "@/server/env";

import { createFakeIssuer, FAKE_CLIENT_ID, type FakeIssuer } from "../helpers/fake-google";

const NONCE = "n".repeat(43);
let google: FakeIssuer;
let other: FakeIssuer;

beforeAll(async () => {
  google = await createFakeIssuer("https://accounts.google.com");
  other = await createFakeIssuer("https://accounts.google.com");
});

function verify(token: string, overrides: Partial<Parameters<typeof verifyIdToken>[1]> = {}) {
  return verifyIdToken(token, {
    keys: createLocalJWKSet(google.jwks),
    issuers: GOOGLE_ISSUERS,
    clientId: FAKE_CLIENT_ID,
    nonce: NONCE,
    ...overrides,
  });
}

async function reason(promise: Promise<unknown>): Promise<string> {
  try {
    await promise;
  } catch (error) {
    expect(error).toBeInstanceOf(GoogleAuthError);
    return (error as GoogleAuthError).reason;
  }
  throw new Error("expected a GoogleAuthError");
}

describe("verifyIdToken", () => {
  it("accepts a good token and returns the subject and the lowercased email", async () => {
    const token = await google.sign({ nonce: NONCE, email: "Ada.Lovelace@Example.TEST" });
    expect(await verify(token)).toEqual({ subject: "100000000000000000001", email: "ada.lovelace@example.test" });
  });

  it("accepts the issuer without https:// too", async () => {
    const token = await google.sign({ nonce: NONCE, iss: "accounts.google.com" });
    expect((await verify(token)).subject).toBe("100000000000000000001");
  });

  it.each([
    ["a wrong audience", { aud: "someone-else.apps.googleusercontent.com" }],
    ["a wrong issuer", { iss: "https://evil.example" }],
    ["no subject", { sub: null }],
  ])("rejects %s", async (_name, claims) => {
    expect(await reason(verify(await google.sign({ nonce: NONCE, ...claims })))).toBe("id_token_invalid");
  });

  it("rejects a token signed by another key", async () => {
    expect(await reason(verify(await other.sign({ nonce: NONCE })))).toBe("id_token_invalid");
  });

  it("rejects an expired token (beyond the 30 s tolerance) and accepts one within it", async () => {
    const expired = await google.sign({ nonce: NONCE }, { iatOffsetSec: -600, expiresInSec: 540 });
    expect(await reason(verify(expired))).toBe("id_token_invalid");
    const borderline = await google.sign({ nonce: NONCE }, { iatOffsetSec: -100, expiresInSec: 90 });
    expect((await verify(borderline)).subject).toBeTruthy();
  });

  it("rejects a token issued in the future", async () => {
    expect(await reason(verify(await google.sign({ nonce: NONCE }, { iatOffsetSec: 600 })))).toBe("id_token_invalid");
  });

  it("rejects a tampered payload", async () => {
    const [h, p, s] = (await google.sign({ nonce: NONCE })).split(".");
    const payload = JSON.parse(Buffer.from(p, "base64url").toString());
    payload.sub = "attacker";
    const forged = [h, Buffer.from(JSON.stringify(payload)).toString("base64url"), s].join(".");
    expect(await reason(verify(forged))).toBe("id_token_invalid");
  });

  it("rejects an unsigned (alg none) token", async () => {
    const enc = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");
    const now = Math.floor(Date.now() / 1000);
    const none = `${enc({ alg: "none" })}.${enc({ iss: GOOGLE_ISSUERS[0], aud: FAKE_CLIENT_ID, sub: "x", iat: now, exp: now + 60, nonce: NONCE, email: "a@b.test", email_verified: true })}.`;
    expect(await reason(verify(none))).toBe("id_token_invalid");
  });

  it("rejects a wrong or missing nonce", async () => {
    expect(await reason(verify(await google.sign({ nonce: "other-nonce" })))).toBe("nonce_mismatch");
    expect(await reason(verify(await google.sign({})))).toBe("id_token_claims");
  });

  it.each([
    ["false", false],
    ["the string 'true'", "true"],
    ["missing", null],
  ])("rejects email_verified %s", async (_name, value) => {
    expect(await reason(verify(await google.sign({ nonce: NONCE, email_verified: value })))).toBe("email_unverified");
  });

  it("rejects a missing or malformed email", async () => {
    expect(await reason(verify(await google.sign({ nonce: NONCE, email: null })))).toBe("id_token_claims");
    expect(await reason(verify(await google.sign({ nonce: NONCE, email: "not-an-email" })))).toBe("id_token_claims");
  });
});

const ENV = {
  GOOGLE_CLIENT_ID: FAKE_CLIENT_ID,
  GOOGLE_CLIENT_SECRET: "secret",
  GOOGLE_OIDC_BASE_URL: undefined,
  AUTH_URL: "https://lemma-yard.vercel.app/",
};

describe("googleConfig", () => {
  it("is null unless both the client id and the secret are set", () => {
    expect(googleConfig({ ...ENV, GOOGLE_CLIENT_ID: undefined })).toBeNull();
    expect(googleConfig({ ...ENV, GOOGLE_CLIENT_SECRET: undefined })).toBeNull();
  });

  it("uses Google's endpoints and the AUTH_URL origin for the redirect URI", () => {
    expect(googleConfig(ENV)).toMatchObject({
      issuers: GOOGLE_ISSUERS,
      authorizationEndpoint: "https://accounts.google.com/o/oauth2/v2/auth",
      tokenEndpoint: "https://oauth2.googleapis.com/token",
      jwksUri: "https://www.googleapis.com/oauth2/v3/certs",
      redirectUri: "https://lemma-yard.vercel.app/api/auth/google/callback",
    });
  });

  it("points every endpoint at the test issuer when GOOGLE_OIDC_BASE_URL is set", () => {
    expect(googleConfig({ ...ENV, GOOGLE_OIDC_BASE_URL: "http://localhost:5999/" })).toMatchObject({
      issuers: ["http://localhost:5999"],
      authorizationEndpoint: "http://localhost:5999/authorize",
      tokenEndpoint: "http://localhost:5999/token",
      jwksUri: "http://localhost:5999/jwks",
    });
  });
});

describe("authorizationUrl", () => {
  it("asks for a code with openid email profile, state, nonce and an S256 challenge", () => {
    const config = googleConfig(ENV)!;
    const secrets = newFlowSecrets();
    const url = new URL(authorizationUrl(config, secrets));
    expect(url.origin + url.pathname).toBe(config.authorizationEndpoint);
    expect(Object.fromEntries(url.searchParams)).toEqual({
      response_type: "code",
      client_id: FAKE_CLIENT_ID,
      redirect_uri: config.redirectUri,
      scope: "openid email profile",
      state: secrets.state,
      nonce: secrets.nonce,
      code_challenge: createHash("sha256").update(secrets.verifier).digest("base64url"),
      code_challenge_method: "S256",
      prompt: "select_account",
    });
    expect(url.toString()).not.toContain(secrets.verifier);
    expect(url.toString()).not.toContain("secret");
  });

  it("makes fresh, distinct 256-bit secrets", () => {
    const a = newFlowSecrets();
    const b = newFlowSecrets();
    expect(new Set([a.state, a.nonce, a.verifier, b.state, b.nonce, b.verifier]).size).toBe(6);
    expect(a.verifier).toMatch(/^[A-Za-z0-9_-]{43}$/);
  });

  it("computes the RFC 7636 example challenge", () => {
    expect(pkceChallenge("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe("E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM");
  });
});

describe("exchangeCode", () => {
  const config = googleConfig(ENV)!;

  it("posts the code, verifier and client credentials as a form and returns the id_token", async () => {
    const fetchMock = vi.fn<(url: string | URL | Request, init?: RequestInit) => Promise<Response>>(async () =>
      Response.json({ id_token: "header.payload.sig", access_token: "at", token_type: "Bearer" }),
    );
    expect(await exchangeCode(config, "the-code", "the-verifier", fetchMock as typeof fetch)).toBe("header.payload.sig");
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(config.tokenEndpoint);
    expect(init?.method).toBe("POST");
    expect(Object.fromEntries(new URLSearchParams(String(init?.body)))).toEqual({
      grant_type: "authorization_code",
      code: "the-code",
      redirect_uri: config.redirectUri,
      client_id: FAKE_CLIENT_ID,
      client_secret: "secret",
      code_verifier: "the-verifier",
    });
  });

  it("maps HTTP errors, network errors and malformed responses to fixed reasons", async () => {
    const reply = (r: Response | Error) => (async () => {
      if (r instanceof Error) throw r;
      return r;
    }) as unknown as typeof fetch;
    expect(await reason(exchangeCode(config, "c", "v", reply(Response.json({ error: "invalid_grant" }, { status: 400 }))))).toBe("token_http");
    expect(await reason(exchangeCode(config, "c", "v", reply(new TypeError("fetch failed"))))).toBe("token_network");
    expect(await reason(exchangeCode(config, "c", "v", reply(Response.json({ access_token: "x" }))))).toBe("token_response");
    expect(await reason(exchangeCode(config, "c", "v", reply(new Response("<html>"))))).toBe("token_response");
  });
});

const required = { DATABASE_URL: "postgres://u:p@localhost:5433/db", AUTH_SECRET: "x".repeat(32) };
const strongSecret = "Q3v8Zr1xLm0pWt5nYb7cKd2eHf4gJa6s9U";

describe("env (AC-GSI-1, AC-GSI-13)", () => {
  it("requires both Google variables or neither", () => {
    expect(() => parseEnv({ ...required, GOOGLE_CLIENT_ID: "id" })).toThrow(/GOOGLE_CLIENT_SECRET/);
    expect(() => parseEnv({ ...required, GOOGLE_CLIENT_SECRET: "s" })).toThrow(/GOOGLE_CLIENT_ID/);
    expect(parseEnv({ ...required, GOOGLE_CLIENT_ID: "id", GOOGLE_CLIENT_SECRET: "s" }).GOOGLE_CLIENT_ID).toBe("id");
    expect(parseEnv(required).GOOGLE_CLIENT_ID).toBeUndefined();
  });

  it("accepts GOOGLE_OIDC_BASE_URL locally but rejects it in production", () => {
    const local = { ...required, GOOGLE_OIDC_BASE_URL: "http://localhost:5999" };
    expect(parseEnv(local).GOOGLE_OIDC_BASE_URL).toBe("http://localhost:5999");
    expect(parseEnv({ ...local, NODE_ENV: "production", AUTH_URL: "http://localhost:4100" }).GOOGLE_OIDC_BASE_URL).toBeTruthy();
    expect(() => parseEnv({ ...local, AUTH_SECRET: strongSecret, VERCEL: "1" })).toThrow(/GOOGLE_OIDC_BASE_URL/);
    expect(() =>
      parseEnv({ ...local, AUTH_SECRET: strongSecret, NODE_ENV: "production", AUTH_URL: "https://lemma-yard.vercel.app" }),
    ).toThrow(/GOOGLE_OIDC_BASE_URL/);
    expect(() => parseEnv({ ...required, GOOGLE_OIDC_BASE_URL: "ftp://x" })).toThrow(/GOOGLE_OIDC_BASE_URL/);
  });
});

describe("usernameBaseFromEmail (AC-GSI-6)", () => {
  it.each([
    ["ada@example.test", "ada"],
    ["Ada.Lovelace+code@example.test", "ada_lovelace_code"],
    ["josé.núñez@example.test", "jose_nunez"],
    ["__x..y__@example.test", "x_y"],
    ["jo@example.test", "jo_user"],
    ["a@example.test", "a_user"],
    ["...@example.test", "user"],
    ["日本語@example.test", "user"],
    ["averyveryverylongemailaddress@example.test", "averyveryverylongema"],
    ["abcdefghijklmnopqrs.tuv@example.test", "abcdefghijklmnopqrs"],
  ])("%s → %s", (email, expected) => {
    const base = usernameBaseFromEmail(email);
    expect(base).toBe(expected);
    expect(base).toMatch(USERNAME_PATTERN);
  });

  it("numbers candidates within 20 characters", () => {
    expect(usernameCandidate("ada", 1)).toBe("ada");
    expect(usernameCandidate("ada", 2)).toBe("ada2");
    expect(usernameCandidate("a".repeat(20), 12)).toBe(`${"a".repeat(18)}12`);
    expect(firstFreeUsername("ada", new Set(["ada", "ada2"]))).toBe("ada3");
    expect(firstFreeUsername("ada", new Set(["ada"]), 1)).toBeNull();
  });
});

describe("messages", () => {
  it("maps only known codes, never echoes the URL", () => {
    expect(googleErrorMessage("google_email_exists")).toBe(
      "An account with this email already exists. Log in with your password, then use Continue with Google to link it.",
    );
    expect(googleErrorMessage(["google_cancelled"])).toBe("Google sign-in was cancelled.");
    expect(googleErrorMessage("<script>")).toBeNull();
    expect(googleErrorMessage("toString")).toBeNull();
    expect(googleLinkMessage("linked")).toMatch(/linked/);
    expect(googleLinkMessage(undefined)).toBeNull();
    expect(googleStartHref("/rooms?tab=a&b=c")).toBe("/api/auth/google/start?next=%2Frooms%3Ftab%3Da%26b%3Dc");
    expect(googleStartHref(null)).toBe("/api/auth/google/start");
  });
});
