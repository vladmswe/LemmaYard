// fast-check inputs for the hash tables players.
import fc from "fast-check";

import { HASH_MAX_OPS, type HashOp, type HashOpsInput } from "@/lib/guide/traces/hash";

/** Keys drawn from a few residues so collisions are common. */
const keyArb = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 99 }) },
  { weight: 2, arbitrary: fc.tuple(fc.integer({ min: 0, max: 12 }), fc.constantFrom(0, 3)).map(([q, r]) => q * 8 + r) },
);

export const opArb: fc.Arbitrary<HashOp> = fc.record({
  kind: fc.oneof(
    { weight: 5, arbitrary: fc.constant("add" as const) },
    { weight: 3, arbitrary: fc.constant("find" as const) },
    { weight: 2, arbitrary: fc.constant("remove" as const) },
  ),
  key: keyArb,
});

export const hashInputArb: fc.Arbitrary<HashOpsInput> = fc.record({
  ops: fc.array(opArb, { minLength: 1, maxLength: HASH_MAX_OPS }),
});

const add = (keys: readonly number[]): HashOp[] => keys.map((key) => ({ kind: "add", key }));

/**
 * Threshold scripts: 5..8 distinct adds (growth happens at the 7th), or 8..9
 * adds into one probing cluster (the table fills at 8), then a short mixed tail.
 */
export const hashBoundaryArb: fc.Arbitrary<HashOpsInput> = fc
  .record({
    n: fc.integer({ min: 5, max: 9 }),
    base: fc.integer({ min: 0, max: 7 }),
    same: fc.boolean(),
    tail: fc.array(opArb, { maxLength: 3 }),
  })
  .map(({ n, base, same, tail }) => ({
    ops: [...add(Array.from({ length: n }, (_, k) => (same ? base + 8 * k : base + 11 * k) % 100)), ...tail].slice(0, HASH_MAX_OPS),
  }));
