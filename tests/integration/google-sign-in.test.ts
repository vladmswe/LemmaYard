// Google sign-in through the real route handlers and the test database
// (docs/specs/google-sign-in.md): start + callback, account rules a-d
// (AC-GSI-5), username derivation and races (AC-GSI-6), password login of a
// Google-only account (AC-GSI-7), errors (AC-GSI-3/4/8), limits (AC-GSI-9) and
// logs (AC-GSI-10). Google is replaced by a local key pair and a stubbed token
// endpoint; nothing goes over the network.
import { createLocalJWKSet } from "jose";
import { eq } from "drizzle-orm";
import { NextRequest } from "next/server";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/server/db";

import type { FakeIssuer } from "../helpers/fake-google";

const FAKE_BASE = "http://fake-google.test";

const state = vi.hoisted(() => {
  // Before anything reads getEnv() in this file's module graph.
  process.env.GOOGLE_CLIENT_ID = "lemmayard-test.apps.googleusercontent.com";
  process.env.GOOGLE_CLIENT_SECRET = "fake-client-secret-for-tests";
  process.env.GOOGLE_OIDC_BASE_URL = "http://fake-google.test";
  process.env.AUTH_RATE_LIMITS = "1";
  return {
    db: undefined as Db | undefined,
    cookies: new Map<string, string>(),
    issuer: undefined as FakeIssuer | undefined,
  };
});

vi.mock("@/server/db", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/server/db")>();
  return { ...mod, getDb: () => state.db! };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined),
  }),
}));

vi.mock("@/server/auth/google/oidc", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/server/auth/google/oidc")>();
  return { ...mod, remoteKeySet: () => createLocalJWKSet(state.issuer!.jwks) };
});

vi.mock("@/server/auth/password", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/server/auth/password")>();
  return { ...mod, verifyDummyPassword: vi.fn(mod.verifyDummyPassword) };
});

import { GET as callbackRoute } from "@/app/api/auth/google/callback/route";
import { GET as startRoute } from "@/app/api/auth/google/start/route";
import { POST as loginRoute } from "@/app/api/auth/login/route";
import { GOOGLE_FLOW_COOKIE, SESSION_COOKIE } from "@/server/auth/cookie";
import { verifyDummyPassword } from "@/server/auth/password";
import { resetAuthLimits } from "@/server/auth/rate-limit";
import { signFlowToken, signSessionToken, verifySessionToken } from "@/server/auth/token";
import { userIdentities, users } from "@/server/db/schema";
import { getEnv } from "@/server/env";

import { createFakeIssuer, FAKE_CLIENT_ID } from "../helpers/fake-google";
import { closeTestDb, createUser, getTestDb, resetTestDb } from "../helpers/db";

const ORIGIN = new URL(getEnv().AUTH_URL).origin;

type TokenReply = { claims?: Record<string, unknown>; status?: number; sign?: boolean };
let tokenReply: TokenReply = {};
const tokenRequests: URLSearchParams[] = [];
/** Nonce per authorization code, as Google would remember it. */
const nonces = new Map<string, string>();

const fetchStub = vi.fn(async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input);
  if (url !== `${FAKE_BASE}/token`) throw new Error(`unexpected fetch ${url}`);
  const form = new URLSearchParams(String(init?.body));
  tokenRequests.push(form);
  if (tokenReply.status && tokenReply.status !== 200) {
    return Response.json({ error: "invalid_grant" }, { status: tokenReply.status });
  }
  const nonce = nonces.get(form.get("code") ?? "");
  const idToken = await state.issuer!.sign({ nonce, ...tokenReply.claims });
  return Response.json({ id_token: idToken, access_token: "ya29.fake", token_type: "Bearer" });
});

function setCookies(cookies: Record<string, string | undefined>) {
  state.cookies.clear();
  for (const [k, v] of Object.entries(cookies)) if (v !== undefined) state.cookies.set(k, v);
}

/** Set-Cookie of `name` on a response: value + lowercased attributes. */
function cookieOf(res: Response, name: string) {
  const header = res.headers.getSetCookie().find((c) => c.startsWith(`${name}=`));
  if (!header) return null;
  const [pair, ...attrs] = header.split(";").map((s) => s.trim());
  return { value: pair.slice(name.length + 1), attrs: attrs.map((a) => a.toLowerCase()) };
}

function location(res: Response): URL {
  expect(res.status).toBe(303);
  return new URL(res.headers.get("location")!);
}

/** GET /api/auth/google/start as the browser with an optional session. */
async function start(next: string | null, session?: string) {
  setCookies({ [SESSION_COOKIE]: session });
  const res = await startRoute(
    new NextRequest(`${ORIGIN}/api/auth/google/start${next ? `?next=${encodeURIComponent(next)}` : ""}`),
  );
  const to = location(res);
  const flow = cookieOf(res, GOOGLE_FLOW_COOKIE);
  return { res, to, flow: flow?.value ?? "", flowAttrs: flow?.attrs ?? [] };
}

let codeSeq = 0;

/** Google's side: "approve" the authorization request and send the browser back. */
async function callback(
  started: { to: URL; flow: string },
  options: { session?: string; params?: Record<string, string>; flowCookie?: string | null } = {},
) {
  const code = `code-${++codeSeq}`;
  nonces.set(code, started.to.searchParams.get("nonce")!);
  const params = options.params ?? { code, state: started.to.searchParams.get("state")! };
  setCookies({ [SESSION_COOKIE]: options.session });
  const flowCookie = options.flowCookie === undefined ? started.flow : options.flowCookie;
  const headers: Record<string, string> = {};
  const cookieParts = [
    flowCookie ? `${GOOGLE_FLOW_COOKIE}=${flowCookie}` : null,
    options.session ? `${SESSION_COOKIE}=${options.session}` : null,
  ].filter(Boolean);
  if (cookieParts.length) headers.cookie = cookieParts.join("; ");
  return callbackRoute(
    new NextRequest(`${ORIGIN}/api/auth/google/callback?${new URLSearchParams(params)}`, { headers }),
  );
}

async function signIn(next: string | null = "/rooms", claims: Record<string, unknown> = {}, session?: string) {
  tokenReply = { claims };
  const started = await start(next, session);
  return callback(started, { session });
}

const googleEmail = (sub: string, email: string) => ({ sub, email });

beforeAll(async () => {
  state.db = getTestDb();
  state.issuer = await createFakeIssuer(FAKE_BASE);
  vi.stubGlobal("fetch", fetchStub);
});
beforeEach(async () => {
  await resetTestDb();
  resetAuthLimits();
  tokenReply = {};
  tokenRequests.length = 0;
  fetchStub.mockClear();
  setCookies({});
});
afterEach(() => vi.restoreAllMocks());
afterAll(async () => {
  vi.unstubAllGlobals();
  await closeTestDb();
});

describe("GET /api/auth/google/start", () => {
  it("redirects to the authorization endpoint with PKCE, state and nonce and sets the flow cookie", async () => {
    const { to, flow, flowAttrs } = await start("/rooms?tab=members");
    expect(`${to.origin}${to.pathname}`).toBe(`${FAKE_BASE}/authorize`);
    expect(to.searchParams.get("client_id")).toBe(FAKE_CLIENT_ID);
    expect(to.searchParams.get("redirect_uri")).toBe(`${ORIGIN}/api/auth/google/callback`);
    expect(to.searchParams.get("code_challenge_method")).toBe("S256");
    expect(to.searchParams.get("scope")).toBe("openid email profile");
    expect(flow.split(".")).toHaveLength(3);
    expect(flowAttrs).toEqual(
      expect.arrayContaining(["httponly", "samesite=lax", "path=/api/auth/google", "max-age=600"]),
    );
    // The flow token is not a session token.
    expect(await verifySessionToken(flow)).toBeNull();
  });

  it("sanitises next", async () => {
    tokenReply = { claims: googleEmail("sub-next", "next@example.test") };
    const started = await start("//evil.example/x");
    expect(location(await callback(started)).pathname).toBe("/problems");
  });

  it("answers 404 on both routes when Google sign-in is not configured", async () => {
    const env = getEnv();
    const saved = env.GOOGLE_CLIENT_SECRET;
    env.GOOGLE_CLIENT_SECRET = undefined;
    try {
      expect((await startRoute(new NextRequest(`${ORIGIN}/api/auth/google/start`))).status).toBe(404);
      expect((await callbackRoute(new NextRequest(`${ORIGIN}/api/auth/google/callback?code=x&state=y`))).status).toBe(404);
    } finally {
      env.GOOGLE_CLIENT_SECRET = saved;
    }
  });
});

describe("account rules", () => {
  it("d: creates a password-less user named after the email, links the identity and signs in", async () => {
    const res = await signIn("/rooms", googleEmail("sub-ada", "Ada.Lovelace@Example.test"));
    expect(location(res).pathname).toBe("/rooms");
    const [user] = await getTestDb().select().from(users);
    expect(user).toMatchObject({ email: "ada.lovelace@example.test", username: "ada_lovelace", passwordHash: null });
    const identities = await getTestDb().select().from(userIdentities);
    expect(identities).toEqual([
      expect.objectContaining({ userId: user.id, provider: "google", subject: "sub-ada", email: "ada.lovelace@example.test" }),
    ]);
    const session = cookieOf(res, SESSION_COOKIE)!;
    expect(await verifySessionToken(session.value)).toBe(user.id);
    expect(session.attrs).toEqual(expect.arrayContaining(["httponly", "samesite=lax", "path=/"]));
    // Single use: the flow cookie is cleared.
    expect(cookieOf(res, GOOGLE_FLOW_COOKIE)?.attrs).toContain("max-age=0");
    // The code went to the token endpoint with the verifier and the secret (client_secret_post).
    expect(tokenRequests[0].get("code_verifier")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(tokenRequests[0].get("client_secret")).toBe("fake-client-secret-for-tests");
  });

  it("a: signs in again as the same user, even after the Google email changed", async () => {
    await signIn("/rooms", googleEmail("sub-ada", "ada@example.test"));
    const res = await signIn("/problems", googleEmail("sub-ada", "ada.new@example.test"));
    const [user] = await getTestDb().select().from(users);
    expect(await getTestDb().$count(users)).toBe(1);
    expect(await verifySessionToken(cookieOf(res, SESSION_COOKIE)!.value)).toBe(user.id);
  });

  it("c: never links or signs in when a password account has the email (any case)", async () => {
    await createUser({ email: "ada@example.test", username: "ada" });
    const res = await signIn("/rooms", googleEmail("sub-ada", "ADA@Example.TEST"));
    const to = location(res);
    expect(to.pathname).toBe("/login");
    expect(to.searchParams.get("error")).toBe("google_email_exists");
    expect(to.searchParams.get("next")).toBe("/rooms");
    expect(cookieOf(res, SESSION_COOKIE)).toBeNull();
    expect(await getTestDb().$count(userIdentities)).toBe(0);
    expect(await getTestDb().$count(users)).toBe(1);
  });

  it("b: links Google to the signed-in user, who can then sign in with it", async () => {
    const owner = await createUser({ email: "ada@example.test", username: "ada" });
    const session = await signSessionToken(owner.id);
    const res = await signIn(`/u/ada`, googleEmail("sub-ada", "ada@example.test"), session);
    const to = location(res);
    expect(`${to.pathname}${to.search}`).toBe("/u/ada?google=linked");
    expect(cookieOf(res, SESSION_COOKIE)).toBeNull(); // the session stays as it is
    expect((await getTestDb().select().from(userIdentities))[0]).toMatchObject({ userId: owner.id, subject: "sub-ada" });

    // Signed out: rule a now signs in as the owner (no email collision any more).
    const again = await signIn("/rooms", googleEmail("sub-ada", "ada@example.test"));
    expect(await verifySessionToken(cookieOf(again, SESSION_COOKIE)!.value)).toBe(owner.id);
    // Linking the same account twice is fine.
    const twice = await signIn("/u/ada", googleEmail("sub-ada", "ada@example.test"), session);
    expect(location(twice).searchParams.get("google")).toBe("linked");
  });

  it("b: links a Google account with a different email too (explicit user action)", async () => {
    const owner = await createUser({ email: "ada@work.test", username: "ada" });
    const res = await signIn("/u/ada", googleEmail("sub-ada", "ada.personal@example.test"), await signSessionToken(owner.id));
    expect(location(res).searchParams.get("google")).toBe("linked");
  });

  it("b: refuses a Google account that is linked to another user", async () => {
    await signIn("/rooms", googleEmail("sub-ada", "ada@example.test"));
    const other = await createUser({ email: "bob@example.test", username: "bob" });
    const res = await signIn("/u/bob", googleEmail("sub-ada", "ada@example.test"), await signSessionToken(other.id));
    const to = location(res);
    expect(`${to.pathname}${to.search}`).toBe("/u/bob?google=linked_elsewhere");
    expect(await getTestDb().$count(userIdentities, eq(userIdentities.userId, other.id))).toBe(0);
  });

  it("b: does not link when the signed-in user changed between start and callback", async () => {
    const a = await createUser({ username: "aaa" });
    const b = await createUser({ username: "bbb" });
    tokenReply = { claims: googleEmail("sub-x", "x@example.test") };
    const started = await start("/u/aaa", await signSessionToken(a.id));
    const res = await callback(started, { session: await signSessionToken(b.id) });
    expect(location(res).searchParams.get("error")).toBe("google_expired");
    expect(await getTestDb().$count(userIdentities)).toBe(0);
  });

  it("d: adds a numeric suffix when the username is taken", async () => {
    await createUser({ username: "ada" });
    await createUser({ username: "ada2" });
    await createUser({ username: "ada_lovelace" }); // shares the LIKE prefix "ada" only partly
    await signIn("/rooms", googleEmail("sub-ada", "ada@example.test"));
    const [created] = await getTestDb().select().from(users).where(eq(users.email, "ada@example.test"));
    expect(created.username).toBe("ada3");
  });

  it("d: two concurrent callbacks for the same new Google account create one user", async () => {
    tokenReply = { claims: googleEmail("sub-race", "race@example.test") };
    const first = await start("/rooms");
    const second = await start("/rooms");
    const [r1, r2] = await Promise.all([callback(first), callback(second)]);
    expect(await getTestDb().$count(users)).toBe(1);
    const [user] = await getTestDb().select().from(users);
    for (const res of [r1, r2]) {
      expect(location(res).pathname).toBe("/rooms");
      expect(await verifySessionToken(cookieOf(res, SESSION_COOKIE)!.value)).toBe(user.id);
    }
  });
});

describe("password login of a Google-only account (AC-GSI-7)", () => {
  it("fails like a wrong password, with the dummy argon2 verify", async () => {
    await signIn("/rooms", googleEmail("sub-ada", "ada@example.test"));
    vi.mocked(verifyDummyPassword).mockClear();
    const res = await loginRoute(
      new Request(`${ORIGIN}/api/auth/login`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: "ada@example.test", password: "anything at all" }),
      }),
    );
    expect(res.status).toBe(401);
    expect(await res.json()).toEqual({ error: "Invalid email or password." });
    expect(verifyDummyPassword).toHaveBeenCalledTimes(1);
  });
});

describe("failures", () => {
  it.each([
    ["a missing flow cookie", { flowCookie: null }],
    ["a forged flow cookie", { flowCookie: "eyJhbGciOiJIUzI1NiJ9.e30.x" }],
  ])("%s ends at /login with the expired message and no call to Google", async (_name, options) => {
    const started = await start("/rooms");
    const to = location(await callback(started, options));
    expect(`${to.pathname}?${to.searchParams}`).toBe("/login?error=google_expired");
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("a state mismatch (CSRF) is refused", async () => {
    const started = await start("/rooms");
    const to = location(await callback(started, { params: { code: "c", state: "x".repeat(43) } }));
    expect(to.searchParams.get("error")).toBe("google_expired");
    expect(fetchStub).not.toHaveBeenCalled();
  });

  it("a flow cookie of another browser does not match this state", async () => {
    const mine = await start("/rooms");
    const theirs = await signFlowToken({ state: "s".repeat(43), nonce: "n".repeat(43), verifier: "v".repeat(43), next: "/", link: null });
    const to = location(await callback(mine, { flowCookie: theirs }));
    expect(to.searchParams.get("error")).toBe("google_expired");
  });

  it("maps access_denied to cancelled and other Google errors to failed", async () => {
    const started = await start("/rooms");
    const state = started.to.searchParams.get("state")!;
    const denied = location(await callback(started, { params: { error: "access_denied", state } }));
    expect(denied.searchParams.get("error")).toBe("google_cancelled");
    expect(denied.searchParams.get("next")).toBe("/rooms");
    const other = location(await callback(started, { params: { error: "server_error", state } }));
    expect(other.searchParams.get("error")).toBe("google_failed");
  });

  it("a linking user gets the status on their page", async () => {
    const owner = await createUser({ username: "ada" });
    const session = await signSessionToken(owner.id);
    const started = await start("/u/ada", session);
    const res = await callback(started, {
      session,
      params: { error: "access_denied", state: started.to.searchParams.get("state")! },
    });
    const to = location(res);
    expect(`${to.pathname}${to.search}`).toBe("/u/ada?google=google_cancelled");
  });

  it("token endpoint errors, bad tokens and unverified emails never sign in, and logs hold no values", async () => {
    const errors = vi.spyOn(console, "error").mockImplementation(() => {});
    const outcomes: string[] = [];
    for (const reply of [
      { status: 400 },
      { claims: { aud: "someone-else" } },
      { claims: { nonce: "wrong-nonce-wrong-nonce" } },
      { claims: { email_verified: false } },
    ] satisfies TokenReply[]) {
      tokenReply = reply;
      const started = await start("/rooms");
      const res = await callback(started);
      expect(cookieOf(res, SESSION_COOKIE)).toBeNull();
      outcomes.push(location(res).searchParams.get("error")!);
      const logged = errors.mock.calls.flat().join("\n");
      for (const secret of [
        started.to.searchParams.get("state")!,
        started.to.searchParams.get("nonce")!,
        started.flow,
        "fake-client-secret-for-tests",
        "ada@example.test",
        `code-${codeSeq}`,
      ]) {
        expect(logged).not.toContain(secret);
      }
    }
    expect(outcomes).toEqual(["google_failed", "google_failed", "google_failed", "google_unverified"]);
    expect(await getTestDb().$count(users)).toBe(0);
    expect(errors.mock.calls.flat().join("\n")).toMatch(/"reason":"token_http".*\n?.*/);
  });

  it("limits start and callback requests per address (AC-GSI-9)", async () => {
    const req = () =>
      startRoute(new NextRequest(`${ORIGIN}/api/auth/google/start`, { headers: { "x-forwarded-for": "203.0.113.9" } }));
    for (let i = 0; i < 30; i++) expect(new URL((await req()).headers.get("location")!).origin).toBe(FAKE_BASE);
    const blocked = location(await req());
    expect(`${blocked.pathname}?${blocked.searchParams}`).toBe("/login?error=google_rate_limited");
    // Another address is not affected.
    const other = await startRoute(
      new NextRequest(`${ORIGIN}/api/auth/google/start`, { headers: { "x-forwarded-for": "203.0.113.10" } }),
    );
    expect(new URL(other.headers.get("location")!).origin).toBe(FAKE_BASE);
  });
});
