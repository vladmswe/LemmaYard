import type { InputPreset } from "../../contracts";
import { mulberry32, randomInt } from "../../random";

import type { FastSlowInput, ListOp, ListOpsInput, ReverseInput } from "./types";

// ------------------------------------------------------------ list.ops

/** Default: insert in the middle (asks which write comes first), delete the head (the sentinel's job), a find and a miss. */
export const LIST_OPS_DEFAULT: ListOpsInput = {
  start: [3, 9, 7],
  ops: [
    { kind: "insert", index: 2, value: 5 },
    { kind: "delete", value: 3 },
    { kind: "find", value: 7 },
    { kind: "delete", value: 4 },
  ],
};

export const LIST_OPS_PRESETS: readonly InputPreset<ListOpsInput>[] = [
  {
    id: "head",
    label: "Insert and delete at the head",
    value: { start: [8, 6], ops: [{ kind: "insert", index: 0, value: 1 }, { kind: "delete", value: 1 }, { kind: "delete", value: 8 }] },
  },
  {
    id: "tail",
    label: "Insert at the end",
    value: { start: [2, 4], ops: [{ kind: "insert", index: 2, value: 6 }, { kind: "insert", index: 3, value: 8 }, { kind: "find", value: 8 }] },
  },
  {
    id: "empty",
    label: "Start from an empty list",
    value: {
      start: [],
      ops: [
        { kind: "insert", index: 0, value: 5 },
        { kind: "insert", index: 1, value: 7 },
        { kind: "delete", value: 5 },
        { kind: "delete", value: 7 },
        { kind: "find", value: 7 },
      ],
    },
  },
  {
    id: "range",
    label: "Index out of range",
    value: { start: [1, 2], ops: [{ kind: "insert", index: 5, value: 9 }, { kind: "insert", index: 2, value: 3 }] },
  },
  {
    id: "duplicates",
    label: "Duplicate values",
    value: { start: [4, 1, 4], ops: [{ kind: "delete", value: 4 }, { kind: "find", value: 4 }] },
  },
];

/** "Random" preset: 2..5 start values, 3..6 ops (an insert index can run past the end). */
export function randomListOpsInput(seed: number): ListOpsInput {
  const rng = mulberry32(seed);
  const start = Array.from({ length: randomInt(rng, 2, 5) }, () => randomInt(rng, 1, 50));
  let size = start.length;
  const seen = start.slice();
  const ops: ListOp[] = [];
  const count = randomInt(rng, 3, 6);
  for (let k = 0; k < count; k++) {
    const r = rng();
    const pick = () => (rng() < 0.7 && seen.length ? (seen[randomInt(rng, 0, seen.length - 1)] as number) : randomInt(rng, 1, 50));
    if (r < 0.45) {
      const value = randomInt(rng, 1, 50);
      const index = randomInt(rng, 0, size + 1);
      ops.push({ kind: "insert", index, value });
      if (index <= size) {
        size++;
        seen.push(value);
      }
    } else if (r < 0.75) {
      ops.push({ kind: "delete", value: pick() });
    } else {
      ops.push({ kind: "find", value: pick() });
    }
  }
  return { start, ops };
}

// ------------------------------------------------------------ list.reverse

export const REVERSE_DEFAULT: ReverseInput = { values: [4, 8, 15, 16, 23] };

export const REVERSE_PRESETS: readonly InputPreset<ReverseInput>[] = [
  { id: "one", label: "One node", value: { values: [7] } },
  { id: "two", label: "Two nodes", value: { values: [1, 2] } },
  { id: "long", label: "Eight nodes", value: { values: [1, 2, 3, 4, 5, 6, 7, 8] } },
  { id: "repeated", label: "Repeated values", value: { values: [5, 5, 3] } },
];

/** "Random" preset: 3..8 values from 1 to 99. */
export function randomReverseInput(seed: number): ReverseInput {
  const rng = mulberry32(seed);
  return { values: Array.from({ length: randomInt(rng, 3, 8) }, () => randomInt(rng, 1, 99)) };
}

// ------------------------------------------------------------ list.fastslow

/** Default: the last node points back at index 2; fast laps the loop and lands on slow in round 4. */
export const FASTSLOW_DEFAULT: FastSlowInput = { values: [12, 7, 30, 5, 18, 9], loopTo: 2 };

export const FASTSLOW_PRESETS: readonly InputPreset<FastSlowInput>[] = [
  { id: "odd", label: "No cycle, 5 nodes", value: { values: [1, 2, 3, 4, 5], loopTo: null } },
  { id: "even", label: "No cycle, 6 nodes", value: { values: [1, 2, 3, 4, 5, 6], loopTo: null } },
  { id: "circle", label: "Loop back to the head", value: { values: [10, 20, 30, 40], loopTo: 0 } },
  { id: "self", label: "Last node points at itself", value: { values: [3, 6, 9], loopTo: 2 } },
  { id: "single", label: "One node", value: { values: [42], loopTo: null } },
];

/** "Random" preset: 3..10 values, a loop about half of the time. */
export function randomFastSlowInput(seed: number): FastSlowInput {
  const rng = mulberry32(seed);
  const n = randomInt(rng, 3, 10);
  const values = Array.from({ length: n }, () => randomInt(rng, 1, 99));
  return { values, loopTo: rng() < 0.5 ? randomInt(rng, 0, n - 1) : null };
}
