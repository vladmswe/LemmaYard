import type { InputPreset } from "../../contracts";
import { mulberry32, randomInt } from "../../random";

import type { HashOp, HashOpsInput } from "./types";

const add = (...keys: number[]): HashOp[] => keys.map((key) => ({ kind: "add", key }));
const find = (key: number): HashOp => ({ kind: "find", key });
const remove = (key: number): HashOp => ({ kind: "remove", key });

// ------------------------------------------------------------ hash.chain

/**
 * Default: 20 collides with 12 in bucket 4 (the "which bucket?" question),
 * find 20 walks the chain, find 28 misses after two comparisons, remove 12
 * unlinks the head of a chain. Six keys at most: no resize.
 */
export const CHAIN_DEFAULT: HashOpsInput = {
  ops: [...add(12, 5, 20, 7), find(20), find(28), remove(12), find(20)],
};

export const CHAIN_PRESETS: readonly InputPreset<HashOpsInput>[] = [
  { id: "spread", label: "Keys in different buckets", value: { ops: [...add(1, 2, 3, 4), find(3), find(9)] } },
  { id: "one-bucket", label: "All in one bucket: 0, 8, 16...", value: { ops: [...add(0, 8, 16, 24, 32, 40), find(40), find(48)] } },
  { id: "duplicates", label: "Add the same key twice", value: { ops: [...add(9, 17, 9), remove(9), find(17), remove(9)] } },
  { id: "grow", label: "Seventh key: grow to 16", value: { ops: [...add(3, 11, 19, 6, 14, 22, 30), find(19)] } },
];

/** "Random" preset: 6..12 ops on keys 0..99, mostly adds. */
export function randomChainInput(seed: number): HashOpsInput {
  const rng = mulberry32(seed);
  const count = randomInt(rng, 6, 12);
  const ops: HashOp[] = [];
  for (let k = 0; k < count; k++) {
    const r = rng();
    const key = randomInt(rng, 0, 99);
    ops.push(r < 0.6 ? { kind: "add", key } : r < 0.85 ? find(key) : remove(key));
  }
  return { ops };
}

// ------------------------------------------------------------ hash.resize

/** Default: six keys fill 8 buckets to a load factor of 0.75; adding 33 doubles to 16 and rehashes. */
export const RESIZE_DEFAULT: HashOpsInput = {
  ops: [...add(17, 25, 4, 12, 30, 7, 33), find(25)],
};

export const RESIZE_PRESETS: readonly InputPreset<HashOpsInput>[] = [
  { id: "small-keys", label: "Keys below 8: nothing moves", value: { ops: add(0, 1, 2, 3, 4, 5, 6) } },
  { id: "all-move", label: "Keys 8 to 14: all move", value: { ops: add(8, 9, 10, 11, 12, 13, 14) } },
  { id: "remove-first", label: "A remove makes room", value: { ops: [...add(1, 2, 3, 4, 5, 6), remove(1), ...add(7)] } },
];

// ------------------------------------------------------------ hash.probe

/**
 * Default: 10, 18 and 26 share home slot 2 and form a cluster (the "which
 * slot?" question on add 26); remove 18 leaves a tombstone that find 26 must
 * skip (the second question); 15 wraps from slot 7 to slot 0.
 */
export const PROBE_DEFAULT: HashOpsInput = {
  ops: [...add(10, 18, 26), remove(18), find(26), ...add(7, 15), find(34)],
};

export const PROBE_PRESETS: readonly InputPreset<HashOpsInput>[] = [
  { id: "no-collisions", label: "No collisions", value: { ops: [...add(1, 2, 3), find(2), find(5)] } },
  { id: "wrap", label: "Wrap around: 7, 15, 23", value: { ops: [...add(7, 15, 23), find(23)] } },
  { id: "reuse-tombstone", label: "Reuse a tombstone", value: { ops: [...add(4, 12, 20), remove(12), ...add(20, 28), find(28)] } },
  { id: "full", label: "Fill all 8 slots", value: { ops: [...add(1, 9, 17, 25, 33, 41, 49, 57, 65), find(73)] } },
];

/** "Random" preset: 6..12 ops on keys 0..99 with many collisions modulo 8. */
export function randomProbeInput(seed: number): HashOpsInput {
  const rng = mulberry32(seed);
  const count = randomInt(rng, 6, 12);
  const ops: HashOp[] = [];
  for (let k = 0; k < count; k++) {
    const r = rng();
    const key = randomInt(rng, 0, 4) * 8 + randomInt(rng, 0, 7) * (rng() < 0.5 ? 1 : 0);
    ops.push(r < 0.6 ? { kind: "add", key } : r < 0.8 ? find(key) : remove(key));
  }
  return { ops };
}
