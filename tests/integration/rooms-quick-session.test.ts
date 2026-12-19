// Quick session (docs/specs/rooms-v2.md §21, AC-V2-FP-3): the body built by
// `quickSessionBody` goes through the real create route as a plain member and
// gives a lobby of 4 problems of the chosen difficulty, overriding the room's
// default preset (topics, LeetCode slots, mode). Draw RNG seeded.
import { afterAll, beforeEach, describe, expect, it, vi } from "vitest";

import type { Db } from "@/server/db";

const state = vi.hoisted(() => ({
  db: undefined as Db | undefined,
  cookies: new Map<string, string>(),
}));

vi.mock("@/server/db", async (importOriginal) => {
  const mod = await importOriginal<typeof import("@/server/db")>();
  return { ...mod, getDb: () => state.db! };
});

vi.mock("next/headers", () => ({
  cookies: () => {
    const jar = new Map(state.cookies);
    return Promise.resolve({
      get: (name: string) => (jar.has(name) ? { name, value: jar.get(name)! } : undefined),
    });
  },
}));

vi.mock("@/server/rooms/rng", async () => {
  const { createSeededRng } = await import("@/lib/rooms/rng");
  return { sessionRng: () => createSeededRng(7) };
});

import { POST as createRoute } from "@/app/api/rooms/[roomId]/sessions/route";
import { quickSessionBody } from "@/lib/rooms/quick-session";
import type { LobbyView } from "@/lib/rooms/session-view";
import { SESSION_COOKIE } from "@/server/auth/cookie";
import { signSessionToken } from "@/server/auth/token";
import { getEnv } from "@/server/env";

import { closeTestDb, createProblem, createUser, getTestDb, resetTestDb } from "../helpers/db";
import { createRoom } from "../helpers/rooms";

const ORIGIN = new URL(getEnv().AUTH_URL).origin;

type User = Awaited<ReturnType<typeof createUser>>;

async function create(user: User, roomId: string, body: unknown) {
  state.cookies.clear();
  state.cookies.set(SESSION_COOKIE, await signSessionToken(user.id));
  const req = new Request(`${ORIGIN}/api/rooms/${roomId}/sessions`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Origin: ORIGIN },
    body: JSON.stringify(body),
  });
  return createRoute(req, { params: Promise.resolve({ roomId }) });
}

afterAll(closeTestDb);

let alice: User;
let bob: User;
let roomId: string;

beforeEach(async () => {
  await resetTestDb();
  state.db = getTestDb();
  [alice, bob] = await Promise.all([createUser(), createUser()]);
  // The room's default preset asks for 2 problems by rating with a topic: the quick body overrides all of it.
  ({
    room: { id: roomId },
  } = await createRoom({
    owner: alice,
    members: [bob],
    presets: [
      {
        id: "sat",
        name: "Saturday",
        problemCount: 2,
        durationMin: 45,
        mode: "rating",
        challenge: "tough",
        tags: ["graph"],
        avoidSolved: false,
        rated: true,
      },
    ],
    defaultPresetId: "sat",
  }));
  for (const difficulty of ["easy", "medium", "hard"] as const) {
    for (let i = 0; i < 5; i++) await createProblem({ difficulty });
  }
});

describe("quick session through the create route (AC-V2-FP-3)", () => {
  it("a plain member gets a lobby of 4 Medium problems for 120 minutes, hosted by them", async () => {
    const res = await create(bob, roomId, quickSessionBody(120, "medium"));
    expect(res.status).toBe(201);
    const { lobby } = (await res.json()) as { lobby: LobbyView };
    expect(lobby).toMatchObject({ hostId: bob.id, problemCount: 4, durationMin: 120, mode: "difficulty" });
    expect(lobby.settings).toMatchObject({ tags: [], mixMode: "manual", mix: { easy: 0, medium: 4, hard: 0 } });
    expect(lobby.slots.map((s) => s.difficulty)).toEqual(["medium", "medium", "medium", "medium"]);
    expect(lobby.drawError).toBeUndefined();
  });

  it("Mixed draws 1 Easy, 2 Medium and 1 Hard", async () => {
    const res = await create(alice, roomId, quickSessionBody(60, "mixed"));
    expect(res.status).toBe(201);
    const { lobby } = (await res.json()) as { lobby: LobbyView };
    expect(lobby.durationMin).toBe(60);
    expect(lobby.actualMix).toEqual({ easy: 1, medium: 2, hard: 1 });
  });
});
