// Owner decision (docs/AGENT-HANDOFF.md §2): when the database is unreachable
// the API answers 503 with the plain "service unavailable" message (never a
// bare 500 with a stack), logs the failure without SQL params, and the page
// chrome (header, footer) renders as a guest instead of failing the layout.
// The database is "down" through a real pool pointed at a closed port, so
// pg raises ECONNREFUSED wrapped in Drizzle's "Failed query ... params" error.
import { DrizzleQueryError } from "drizzle-orm/errors";
import type { ReactElement, ReactNode } from "react";
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/server/db";

const state = vi.hoisted(() => ({
  /** Served by getDb(), in order; the last one stays. */
  dbs: [] as Db[],
  cookies: new Map<string, string>(),
}));

vi.mock("@/server/db", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/server/db")>();
  return { ...mod, getDb: () => (state.dbs.length > 1 ? state.dbs.shift()! : state.dbs[0]) };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (state.cookies.has(name) ? { name, value: state.cookies.get(name)! } : undefined),
  }),
}));

import { GET as myRating } from "@/app/api/me/rating/route";
import { POST as runRoute } from "@/app/api/problems/[slug]/run/route";
import { POST as submitRoute } from "@/app/api/problems/[slug]/submit/route";
import { POST as renameRoom } from "@/app/api/rooms/[roomId]/rename/route";
import { GET as roomDetail } from "@/app/api/rooms/[roomId]/route";
import { GET as lobby } from "@/app/api/rooms/[roomId]/sessions/[sessionId]/lobby/route";
import { POST as startSession } from "@/app/api/rooms/[roomId]/sessions/[sessionId]/start/route";
import { POST as joinRoom } from "@/app/api/rooms/join/route";
import { GET as listRooms, POST as createRoom } from "@/app/api/rooms/route";
import { GET as getSubmission } from "@/app/api/submissions/[id]/route";
import { SiteHeader } from "@/components/site-header";
import { SESSION_COOKIE } from "@/server/auth/cookie";
import { getCurrentUserOrGuest } from "@/server/auth/session";
import { signSessionToken } from "@/server/auth/token";
import { createDb } from "@/server/db";
import { DATABASE_UNAVAILABLE_MESSAGE } from "@/server/db/availability";
import { getEnv } from "@/server/env";

import { closeTestDb, createProblem, createUser, getTestDb, resetTestDb } from "../helpers/db";
import { createRoom as createRoomRow, createRoomSession } from "../helpers/rooms";

const ORIGIN = new URL(getEnv().AUTH_URL).origin;
const ROOM = "00000000-0000-4000-8000-000000000001";
const SESSION = "00000000-0000-4000-8000-000000000002";
const MARKER = "MARKER_user_text_7f3a";

const down = createDb("postgres://someone:hunter2secret@127.0.0.1:1/nothing", { ssl: "disable" });
const logged: string[] = [];

function post(path: string, body: unknown): Request {
  return new Request(`${ORIGIN}${path}`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify(body),
  });
}

const get = (path: string) => new Request(`${ORIGIN}${path}`);
const params = <T extends Record<string, string>>(p: T) => ({ params: Promise.resolve(p) });

async function expect503(response: Response, event: string) {
  expect(response.status).toBe(503);
  expect(response.headers.get("Retry-After")).toBe("30");
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(await response.json()).toEqual({ error: DATABASE_UNAVAILABLE_MESSAGE });
  const text = logged.join("\n");
  expect(text).toContain(`"event":"${event}"`);
  expect(text).toContain("ECONNREFUSED");
  // Drizzle's own message ("Failed query: … params: …") and the URL's password never reach the log.
  expect(text).not.toMatch(/Failed query|params:|hunter2secret/);
}

/** Signs in a real user: the first getDb() (the session lookup) works, every later one is down. */
async function signedInThenDown() {
  const user = await createUser();
  state.cookies.set(SESSION_COOKIE, await signSessionToken(user.id));
  state.dbs = [getTestDb(), down.db];
  return user;
}

/** The whole database is down, with a valid session cookie. */
async function allDown() {
  state.cookies.set(SESSION_COOKIE, await signSessionToken("00000000-0000-4000-8000-0000000000aa"));
  state.dbs = [down.db];
}

beforeAll(() => {
  state.dbs = [getTestDb()];
});
beforeEach(async () => {
  await resetTestDb();
  state.dbs = [getTestDb()];
  state.cookies.clear();
  logged.length = 0;
  vi.spyOn(console, "error").mockImplementation((...args: unknown[]) => {
    logged.push(args.map(String).join(" "));
  });
});
afterEach(() => {
  vi.restoreAllMocks();
});
afterAll(async () => {
  await down.pool.end();
  await closeTestDb();
});

describe("API: database unreachable → 503", () => {
  it("rooms mutation (roomMutation): session lookup down, and down after the session lookup", async () => {
    await allDown();
    await expect503(await renameRoom(post(`/api/rooms/${ROOM}/rename`, { name: MARKER }), params({ roomId: ROOM })), "rooms.mutation_failed");

    logged.length = 0;
    await signedInThenDown();
    await expect503(await renameRoom(post(`/api/rooms/${ROOM}/rename`, { name: MARKER }), params({ roomId: ROOM })), "rooms.mutation_failed");
  });

  it("session mutation and session read (sessionMutation, sessionRead)", async () => {
    await signedInThenDown();
    const ids = params({ roomId: ROOM, sessionId: SESSION });
    await expect503(await startSession(post(`/api/rooms/${ROOM}/sessions/${SESSION}/start`, {}), ids), "rooms.session_mutation_failed");
    await signedInThenDown();
    await expect503(await lobby(get(`/api/rooms/${ROOM}/sessions/${SESSION}/lobby`), ids), "rooms.session_read_failed");
  });

  it("rooms routes outside the shared helpers: list, create, detail, join, /api/me/rating", async () => {
    await allDown();
    await expect503(await listRooms(), "rooms.list_failed");
    await expect503(await createRoom(post("/api/rooms", { name: MARKER })), "rooms.create_failed");
    await expect503(await roomDetail(get(`/api/rooms/${ROOM}`), params({ roomId: ROOM })), "rooms.detail_failed");
    await expect503(await joinRoom(post("/api/rooms/join", { token: MARKER })), "rooms.join_failed");
    await expect503(await myRating(), "rooms.my_rating_failed");
  });

  it("GET /api/submissions/[id]", async () => {
    await allDown();
    const id = "00000000-0000-4000-8000-0000000000bb";
    await expect503(await getSubmission(get(`/api/submissions/${id}`), params({ id })), "submissions.get_failed");
  });

  it("run and submit before the insert: session lookup down, and problem lookup down", async () => {
    await createProblem({ slug: "two-sum" });
    const slug = params({ slug: "two-sum" });
    const body = { language: "python", code: `# ${MARKER}\n` };

    await allDown();
    await expect503(await runRoute(post("/api/problems/two-sum/run", body), slug), "submissions.run_failed");

    logged.length = 0;
    await signedInThenDown();
    await expect503(await submitRoute(post("/api/problems/two-sum/submit", body), slug), "submissions.submit_failed");
    expect(logged.join("\n")).not.toContain(MARKER);
  });

  it("other failures stay a generic 500, logged without SQL params", async () => {
    const { room, owner } = await createRoomRow();
    const session = await createRoomSession({ roomId: room.id });
    state.cookies.set(SESSION_COOKIE, await signSessionToken(owner.id));
    const failing = new Proxy(getTestDb(), {
      get(target, prop, receiver) {
        if (prop === "transaction") {
          return () => Promise.reject(new DrizzleQueryError("select 1", [MARKER], new Error("deadlock detected")));
        }
        return Reflect.get(target, prop, receiver);
      },
    });
    state.dbs = [getTestDb(), failing];
    const failed = await lobby(
      get(`/api/rooms/${room.id}/sessions/${session.id}/lobby`),
      params({ roomId: room.id, sessionId: session.id }),
    );
    expect(failed.status).toBe(500);
    expect(await failed.json()).toEqual({ error: "Something went wrong. Try again." });
    const text = logged.join("\n");
    expect(text).toContain("rooms.session_read_failed");
    expect(text).toContain("deadlock detected");
    expect(text).not.toContain(MARKER);
  });
});

describe("page chrome: database unreachable → guest header", () => {
  /** Every element in a (not rendered) element tree. */
  function elements(node: ReactNode): ReactElement<Record<string, unknown>>[] {
    if (Array.isArray(node)) return node.flatMap(elements);
    if (!node || typeof node !== "object" || !("props" in node)) return [];
    const el = node as ReactElement<Record<string, unknown>>;
    return [el, ...elements(el.props.children as ReactNode)];
  }

  it("getCurrentUserOrGuest answers null and logs the failure; SiteHeader shows Log in / Sign up", async () => {
    await allDown();
    expect(await getCurrentUserOrGuest()).toBeNull();
    expect(logged.join("\n")).toContain('"event":"auth.session_lookup_failed"');

    const tree = elements(await SiteHeader({}));
    const hrefs = tree.map((el) => el.props.href).filter(Boolean);
    expect(hrefs).toEqual(expect.arrayContaining(["/login", "/register"]));
    expect(tree.find((el) => "signedIn" in el.props)?.props.signedIn).toBe(false);
    expect(tree.find((el) => "username" in el.props)?.props.username).toBeNull();
  });

  it("a signed-in user still gets their account menu when the database is up", async () => {
    const user = await createUser({ username: "chrome_user" });
    state.cookies.set(SESSION_COOKIE, await signSessionToken(user.id));
    const tree = elements(await SiteHeader({}));
    expect(tree.map((el) => el.props.href)).not.toContain("/login");
    expect(tree.find((el) => "signedIn" in el.props)?.props.signedIn).toBe(true);
  });
});
