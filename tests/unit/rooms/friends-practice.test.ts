// Practise with friends (docs/specs/rooms-v2.md §21, AC-V2-FP-3/4): the quick
// session body and the session screen's status sentence.
import { describe, expect, it } from "vitest";

import type { RoomEvent } from "@/lib/rooms/events";
import { announcementText } from "@/lib/rooms/notifications";
import { quickDurationLabel, quickMix, quickSessionBody, quickSessionSummary } from "@/lib/rooms/quick-session";
import { createSessionBodySchema } from "@/lib/rooms/session-schemas";

describe("quick session (AC-V2-FP-3)", () => {
  it("builds a valid create body: 4 problems by difficulty, no topics, no LeetCode slots", () => {
    const body = quickSessionBody(90, "medium");
    expect(body).toEqual({
      problemCount: 4,
      durationMin: 90,
      mode: "difficulty",
      mixMode: "manual",
      mix: { easy: 0, medium: 4, hard: 0 },
      tags: [],
      avoidSolved: true,
      external: 0,
      leetcodeAuto: false,
      plannedFor: null,
    });
    expect(createSessionBodySchema.safeParse(body).success).toBe(true);
    for (const d of [60, 120] as const) expect(createSessionBodySchema.safeParse(quickSessionBody(d, "hard")).success).toBe(true);
  });

  it("mixes: one level, or 1 Easy · 2 Medium · 1 Hard for Mixed", () => {
    expect(quickMix("easy")).toEqual({ easy: 4, medium: 0, hard: 0 });
    expect(quickMix("hard")).toEqual({ easy: 0, medium: 0, hard: 4 });
    expect(quickMix("mixed")).toEqual({ easy: 1, medium: 2, hard: 1 });
  });

  it("labels", () => {
    expect([60, 90, 120].map((d) => quickDurationLabel(d as 60 | 90 | 120))).toEqual(["1 h", "1 h 30 min", "2 h"]);
    expect(quickSessionSummary(90, "medium")).toBe("4 random Medium problems · 1 h 30 min");
    expect(quickSessionSummary(60, "mixed")).toBe("4 random problems (1 Easy, 2 Medium, 1 Hard) · 1 h");
  });
});

const actor = { userId: "u-alex", username: "alex" };
function solved(over: Partial<{ selfReported: boolean; userId: string }> = {}): RoomEvent {
  return {
    id: "10",
    type: "problem_solved",
    at: "2026-12-19T18:12:34.000Z",
    actor: { ...actor, ...(over.userId ? { userId: over.userId } : {}) },
    payload: {
      position: 2,
      solveSeconds: 754,
      wrongBefore: 0,
      firstSolver: true,
      solvedCount: 1,
      ...(over.selfReported ? { selfReported: true } : {}),
    },
  } as RoomEvent;
}

describe("status sentence (AC-V2-FP-4)", () => {
  it("a friend's solve: name, problem and the time from the start", () => {
    expect(announcementText(solved(), "u-me", "2026-12-19T18:00:00.000Z")).toBe("alex solved Problem 2 (12:34)");
    expect(announcementText(solved({ selfReported: true }), "u-me", null)).toBe("alex marked Problem 2 solved (12:34)");
  });

  it("never the viewer's own solve or own join", () => {
    expect(announcementText(solved({ userId: "u-me" }), "u-me", null)).toBeNull();
    const join = { id: "11", type: "participant_joined", at: "2026-12-19T18:00:00.000Z", actor: { userId: "u-me", username: "me" }, payload: {} } as RoomEvent;
    expect(announcementText(join, "u-me", null)).toBeNull();
  });

  it("other events use their Activity line", () => {
    const failed = {
      id: "12",
      type: "attempt_failed",
      at: "2026-12-19T18:05:00.000Z",
      actor,
      payload: { position: 3, attempts: 1 },
    } as RoomEvent;
    expect(announcementText(failed, "u-me", null)).toBe("alex's attempt on Problem 3 was not accepted");
  });
});
