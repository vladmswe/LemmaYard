// Quick session (docs/specs/rooms-v2.md §21): the owner's "we practise for
// 1.5 hours, give us random problems of difficulty X" in two clicks from the
// room page. It is only a preset-free create body for the existing lobby: 4
// problems drawn at random by difficulty (the v1 difficulty draw, its tiers
// prefer problems nobody here has solved), no topics, no LeetCode slots. The
// host still presses Start once friends have joined. Pure module.
import type { CreateSessionBody } from "./session-schemas";
import type { Mix } from "./types";

export const QUICK_DURATIONS = [60, 90, 120] as const;
export type QuickDuration = (typeof QUICK_DURATIONS)[number];

export const QUICK_LEVELS = ["easy", "medium", "hard", "mixed"] as const;
export type QuickLevel = (typeof QUICK_LEVELS)[number];

export const QUICK_PROBLEM_COUNT = 4;
export const QUICK_DEFAULTS: { durationMin: QuickDuration; level: QuickLevel } = { durationMin: 90, level: "mixed" };

const LEVEL_LABEL: Record<QuickLevel, string> = { easy: "Easy", medium: "Medium", hard: "Hard", mixed: "Mixed" };

export function quickLevelLabel(level: QuickLevel): string {
  return LEVEL_LABEL[level];
}

/** "1 h 30 min" style labels for the duration choice. */
export function quickDurationLabel(min: QuickDuration): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Mixed = a warm-up, two mediums and a stretch (the classic contest shape). */
export function quickMix(level: QuickLevel): Mix {
  const n = QUICK_PROBLEM_COUNT;
  if (level === "mixed") return { easy: 1, medium: 2, hard: 1 };
  return { easy: level === "easy" ? n : 0, medium: level === "medium" ? n : 0, hard: level === "hard" ? n : 0 };
}

/** POST /api/rooms/:roomId/sessions body; explicit fields override the room's default preset. */
export function quickSessionBody(durationMin: QuickDuration, level: QuickLevel): CreateSessionBody {
  return {
    problemCount: QUICK_PROBLEM_COUNT,
    durationMin,
    mode: "difficulty",
    mixMode: "manual",
    mix: quickMix(level),
    tags: [],
    avoidSolved: true,
    external: 0,
    leetcodeAuto: false,
    plannedFor: null,
  };
}

/** "4 random Medium problems · 1 h 30 min" */
export function quickSessionSummary(durationMin: QuickDuration, level: QuickLevel): string {
  const what = level === "mixed" ? "problems (1 Easy, 2 Medium, 1 Hard)" : `${LEVEL_LABEL[level]} problems`;
  return `${QUICK_PROBLEM_COUNT} random ${what} · ${quickDurationLabel(durationMin)}`;
}
