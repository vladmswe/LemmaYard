// Rooms v2 leftovers (docs/specs/rooms-v2.md §2.3, §2.4, §6.8, AC-V2-LO-1..4):
// the problem stats line of the lobby slot cards, the last rating change next
// to ratings, and the lobby head's "Planned for … · weekly session".
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";

import { roomMembers, rooms } from "@/server/db/schema";
import { buildLobbyView } from "@/server/rooms/draw";
import { getRoomDetail } from "@/server/rooms/queries";
import { loadProblemStats } from "@/server/rooms/ratings";
import { getSessionPageData } from "@/server/rooms/session-page";

import { closeTestDb, createProblem, createUser, getTestDb, resetTestDb } from "../helpers/db";
import {
  addRoomMember,
  addSessionParticipant,
  createRoom,
  createRoomSession,
  createSessionResult,
  DEFAULT_SETTINGS,
} from "../helpers/rooms";

type User = Awaited<ReturnType<typeof createUser>>;
type Outcome = "solved" | "failed" | "none";

afterAll(closeTestDb);

let alice: User;
let bob: User;
let carol: User;
let dan: User;
let roomId: string;

beforeEach(async () => {
  await resetTestDb();
  [alice, bob, carol, dan] = await Promise.all([createUser(), createUser(), createUser(), createUser()]);
  ({
    room: { id: roomId },
  } = await createRoom({ owner: alice, members: [bob, carol, dan] }));
  // Everyone joined before the sessions below (they lie in the past).
  await getTestDb()
    .update(roomMembers)
    .set({ joinedAt: new Date(Date.now() - 1000 * 3_600_000) })
    .where(eq(roomMembers.roomId, roomId));
});

const HOUR = 3_600_000;
let clock = Date.now() - 200 * HOUR;

/**
 * A finished session with one problem (position 1). `applied` = ratings
 * applied (`rated_at`); each person: rating at start, delta, outcome.
 */
async function finishedSession(
  problemId: string,
  people: { user: User; rating: number; delta: number; outcome: Outcome }[],
  applied = true,
) {
  clock += 2 * HOUR;
  const startedAt = new Date(clock);
  const s = await createRoomSession({
    roomId,
    hostId: alice.id,
    status: "finished",
    startedAt,
    durationMin: 60,
    rated: true,
    ratedAt: applied ? new Date(clock + HOUR) : null,
    problems: [{ problemId, difficulty: "easy" }],
  });
  for (const p of people) {
    await addSessionParticipant(s.id, p.user.id, { ratingAtStart: p.rating, ratingDelta: applied ? p.delta : null });
    if (p.outcome === "none") continue;
    const solved = p.outcome === "solved";
    await createSessionResult({
      sessionId: s.id,
      userId: p.user.id,
      position: 1,
      attempts: solved ? 1 : 2,
      wrongBeforeAccept: 0,
      firstAcceptedAt: solved ? new Date(clock + 600_000) : null,
      solveSeconds: solved ? 600 : null,
    });
  }
  return s;
}

describe("problem stats (AC-V2-LO-1)", () => {
  it("counts rated pairs of active participants in applied sessions only, with solvers' mean rating", async () => {
    const p = await createProblem();
    for (let i = 0; i < 4; i++) {
      await finishedSession(p.id, [
        { user: alice, rating: 1600, delta: 5, outcome: "solved" },
        { user: bob, rating: 1500, delta: -3, outcome: i < 2 ? "solved" : "failed" },
        { user: carol, rating: 1400, delta: 2, outcome: i === 0 ? "solved" : "failed" },
        // Joined, never submitted: not rated, not a pair.
        { user: dan, rating: 1300, delta: 0, outcome: "none" },
      ]);
    }
    // Ratings not applied yet: ignored.
    await finishedSession(p.id, [{ user: dan, rating: 1300, delta: 0, outcome: "solved" }], false);

    const stats = await loadProblemStats(getTestDb(), [p.id]);
    // alice 4/4, bob 2/4, carol 1/4 → 7 of 12; solvers' mean (4·1600 + 2·1500 + 1400) / 7.
    expect(stats.get(p.id)).toEqual({ pairs: 12, solved: 7, people: 3, avgSolverRating: (4 * 1600 + 2 * 1500 + 1400) / 7 });
  });

  it("a problem never played in a rated session has no row", async () => {
    const p = await createProblem();
    expect((await loadProblemStats(getTestDb(), [p.id])).size).toBe(0);
    expect((await loadProblemStats(getTestDb(), [])).size).toBe(0);
  });

  it("the host's rating-mode lobby carries the rounded line; other members never get it", async () => {
    const p = await createProblem({ difficulty: "easy" });
    const thin = await createProblem({ difficulty: "easy" });
    for (let i = 0; i < 4; i++) {
      await finishedSession(p.id, [
        { user: alice, rating: 1604, delta: 5, outcome: "solved" },
        { user: bob, rating: 1500, delta: -3, outcome: i < 2 ? "solved" : "failed" },
        { user: carol, rating: 1400, delta: 2, outcome: i === 0 ? "solved" : "failed" },
      ]);
    }
    const lobby = await createRoomSession({
      roomId,
      hostId: alice.id,
      settings: { ...DEFAULT_SETTINGS, mode: "rating" },
      problemCount: 2,
      problems: [
        { problemId: p.id, difficulty: "easy" },
        { problemId: thin.id, difficulty: "easy" },
      ],
      participants: [alice.id, bob.id],
    });
    const host = await getTestDb().transaction((tx) => buildLobbyView(tx, lobby, true));
    expect(host.slots[0].rating?.stats).toEqual({ kind: "stats", solvedPercent: 58, pairs: 12, avgSolverRating: 1550 });
    expect(host.slots[1].rating?.stats).toEqual({ kind: "few", pairs: 0, people: 0 });
    const member = await getTestDb().transaction((tx) => buildLobbyView(tx, lobby, false));
    expect(member.slots.every((s) => s.rating?.stats === undefined)).toBe(true);
    expect(JSON.stringify(member)).not.toContain("solvedPercent");
  });
});

describe("last rating change (AC-V2-LO-2)", () => {
  it("is the delta of the member's most recent applied session where they were active", async () => {
    const p = await createProblem();
    await finishedSession(p.id, [
      { user: alice, rating: 1500, delta: 14, outcome: "solved" },
      { user: bob, rating: 1500, delta: -9, outcome: "failed" },
    ]);
    // Later: bob only watched (inactive, delta 0) → his last change stays −9.
    await finishedSession(p.id, [
      { user: alice, rating: 1514, delta: 6, outcome: "solved" },
      { user: bob, rating: 1491, delta: 0, outcome: "none" },
    ]);
    // Not applied yet: ignored.
    await finishedSession(p.id, [{ user: alice, rating: 1520, delta: 0, outcome: "failed" }], false);

    const detail = await getRoomDetail(getTestDb(), roomId, carol.id);
    const by = new Map(detail!.members.map((m) => [m.userId, m.lastRatingDelta]));
    expect(by.get(alice.id)).toBe(6);
    expect(by.get(bob.id)).toBe(-9);
    expect(by.get(carol.id)).toBeNull();
  });

  it("sessions from before the member (re)joined the room do not count", async () => {
    const p = await createProblem();
    const erin = await createUser();
    await finishedSession(p.id, [{ user: alice, rating: 1500, delta: 14, outcome: "solved" }]);
    await addRoomMember(roomId, erin.id, { joinedAt: new Date(clock + 3 * HOUR) });
    const detail = await getRoomDetail(getTestDb(), roomId, erin.id);
    expect(detail!.members.find((m) => m.userId === erin.id)?.lastRatingDelta).toBeNull();
  });
});

describe("lobby head schedule (AC-V2-LO-3)", () => {
  it("the lobby page data carries the room schedule; live sessions do not read it", async () => {
    const schedule = { weekday: 6, time: "18:00", timeZone: "Europe/Kyiv", presetId: null };
    const db = getTestDb();
    await db.update(rooms).set({ schedule }).where(eq(rooms.id, roomId));
    const p = await createProblem();
    const lobby = await createRoomSession({
      roomId,
      hostId: alice.id,
      plannedFor: new Date("2026-10-24T15:00:00Z"),
      problems: [{ problemId: p.id, difficulty: "easy" }],
      participants: [alice.id],
    });
    const data = await getSessionPageData(db, roomId, lobby.id, bob.id);
    expect(data?.room.schedule).toEqual(schedule);
    expect(data?.session.plannedFor).toBe("2026-10-24T15:00:00.000Z");
  });
});
