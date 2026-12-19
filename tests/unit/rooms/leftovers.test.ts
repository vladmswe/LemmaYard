// Rooms v2 leftovers (docs/specs/rooms-v2.md §2.3, §2.4, §6.8, AC-V2-LO-1..3):
// problem stats thresholds and copy, the last rating change label, and the
// lobby head's "Planned for … · weekly session".
import { describe, expect, it } from "vitest";

import { ratingChange, slotRatingLines } from "@/lib/rooms/lobby-rating";
import { problemStatsText, problemStatsView } from "@/lib/rooms/problem-stats";
import { isScheduleOccurrence, nextOccurrence, scheduledPlannedText } from "@/lib/rooms/schedule";

describe("problem stats (§6.8)", () => {
  it("shows nothing per person: below 10 pairs or 3 people it is 'not enough'", () => {
    expect(problemStatsView(undefined)).toEqual({ kind: "few", pairs: 0, people: 0 });
    expect(problemStatsView({ pairs: 9, solved: 9, people: 5, avgSolverRating: 1500 })).toEqual({ kind: "few", pairs: 9, people: 5 });
    expect(problemStatsView({ pairs: 12, solved: 6, people: 2, avgSolverRating: 1500 })).toEqual({ kind: "few", pairs: 12, people: 2 });
  });

  it("rounds the share to whole % and the solvers' rating to 10 points", () => {
    expect(problemStatsView({ pairs: 31, solved: 18, people: 6, avgSolverRating: 1556.4 })).toEqual({
      kind: "stats",
      solvedPercent: 58,
      pairs: 31,
      avgSolverRating: 1560,
    });
    expect(problemStatsView({ pairs: 10, solved: 0, people: 3, avgSolverRating: null })).toEqual({
      kind: "stats",
      solvedPercent: 0,
      pairs: 10,
      avgSolverRating: null,
    });
  });

  it("uses the spec copy", () => {
    expect(problemStatsText({ kind: "stats", solvedPercent: 58, pairs: 31, avgSolverRating: 1560 })).toBe(
      "Solved by 58% of 31 rated attempts · Avg rating of solvers 1560",
    );
    expect(problemStatsText({ kind: "stats", solvedPercent: 0, pairs: 10, avgSolverRating: null })).toBe(
      "Solved by 0% of 10 rated attempts",
    );
    expect(problemStatsText({ kind: "few", pairs: 6, people: 3 })).toBe(
      "Not enough rated attempts yet (6 of 10): rating is the author's estimate",
    );
    expect(problemStatsText({ kind: "few", pairs: 14, people: 2 })).toBe(
      "Not enough people yet (2 of 3): rating is the author's estimate",
    );
  });

  it("the slot card lines carry it only when the server sent it (host)", () => {
    expect(slotRatingLines({ chance: 0.5 })?.stats).toBeUndefined();
    expect(
      slotRatingLines({ chance: 0.5, rating: 1500, target: 1507, deviation: -7, stats: { kind: "few", pairs: 6, people: 3 } })?.stats,
    ).toBe("Not enough rated attempts yet (6 of 10): rating is the author's estimate");
  });
});

describe("last rating change (§2.4, §13)", () => {
  it("always has a sign and a number; none for null or 0", () => {
    expect(ratingChange(14)).toEqual({ text: "+14", positive: true });
    expect(ratingChange(-9)).toEqual({ text: "−9", positive: false });
    expect(ratingChange(0)).toBeNull();
    expect(ratingChange(null)).toBeNull();
    expect(ratingChange(undefined)).toBeNull();
  });
});

describe("lobby head 'Planned for' from the schedule (§2.4, §5)", () => {
  const schedule = { weekday: 6, time: "18:00", timeZone: "Europe/Kyiv" };

  it("recognises the schedule's occurrences across DST", () => {
    // Sat 24 Oct 2026 18:00 Kyiv (UTC+3) and Sat 31 Oct 2026 18:00 (UTC+2, after the change).
    expect(isScheduleOccurrence(schedule, "2026-10-24T15:00:00Z")).toBe(true);
    expect(isScheduleOccurrence(schedule, "2026-10-31T16:00:00Z")).toBe(true);
    expect(isScheduleOccurrence(schedule, "2026-10-31T15:00:00Z")).toBe(false);
    expect(isScheduleOccurrence(schedule, "2026-10-25T15:00:00Z")).toBe(false);
    const next = nextOccurrence(schedule, new Date("2027-03-25T00:00:00Z"));
    expect(isScheduleOccurrence(schedule, next)).toBe(true);
  });

  it("formats in the schedule's zone; other planned times fall back to local time (null)", () => {
    expect(scheduledPlannedText(schedule, "2026-10-24T15:00:00.000Z")).toBe(
      "Planned for Sat, Oct 24 · 18:00 (Europe/Kyiv) · weekly session",
    );
    expect(scheduledPlannedText(schedule, "2026-10-24T15:30:00.000Z")).toBeNull();
    expect(scheduledPlannedText(null, "2026-10-24T15:00:00.000Z")).toBeNull();
    expect(scheduledPlannedText(schedule, null)).toBeNull();
  });
});
