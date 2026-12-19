// Problem stats line of the lobby slot cards (docs/specs/rooms-v2.md §2.3,
// §6.8, §12, §14): "Solved by 58% of 31 rated attempts · Avg rating of solvers
// 1560", or "Not enough rated attempts yet (6 of 10): rating is the author's
// estimate". Aggregates over every rated session on LemmaYard; shown only from
// MIN_PAIRS pairs by MIN_PEOPLE distinct people, rounded (whole %, 10 rating
// points), so a number never points at one person. Pure module.

/** §6.8: at least this many rated (person, problem) pairs ... */
export const PROBLEM_STATS_MIN_PAIRS = 10;
/** ... from at least this many distinct people. */
export const PROBLEM_STATS_MIN_PEOPLE = 3;

/** Raw aggregate of one problem (server query; never sent to the client as is). */
export type ProblemStatsRaw = {
  /** Rated pairs: active participant × this problem in a rated session whose ratings were applied. */
  pairs: number;
  solved: number;
  people: number;
  /** Mean room rating at start of the people who solved it (null when nobody did). */
  avgSolverRating: number | null;
};

/** What the lobby may show (host/owner only). Only rounded values above the thresholds. */
export type ProblemStatsView =
  | { kind: "stats"; solvedPercent: number; pairs: number; avgSolverRating: number | null }
  | { kind: "few"; pairs: number; people: number };

export function problemStatsView(raw: ProblemStatsRaw | undefined): ProblemStatsView {
  const pairs = raw?.pairs ?? 0;
  const people = raw?.people ?? 0;
  if (!raw || pairs < PROBLEM_STATS_MIN_PAIRS || people < PROBLEM_STATS_MIN_PEOPLE) {
    return { kind: "few", pairs, people };
  }
  return {
    kind: "stats",
    solvedPercent: Math.round((raw.solved / pairs) * 100),
    pairs,
    avgSolverRating: raw.avgSolverRating === null ? null : Math.round(raw.avgSolverRating / 10) * 10,
  };
}

/** The card line (§12 copy). */
export function problemStatsText(v: ProblemStatsView): string {
  if (v.kind === "stats") {
    const solved = `Solved by ${v.solvedPercent}% of ${v.pairs} rated attempts`;
    return v.avgSolverRating === null ? solved : `${solved} · Avg rating of solvers ${v.avgSolverRating}`;
  }
  if (v.pairs < PROBLEM_STATS_MIN_PAIRS) {
    return `Not enough rated attempts yet (${v.pairs} of ${PROBLEM_STATS_MIN_PAIRS}): rating is the author's estimate`;
  }
  return `Not enough people yet (${v.people} of ${PROBLEM_STATS_MIN_PEOPLE}): rating is the author's estimate`;
}
