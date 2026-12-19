// fast-check inputs for the linked-lists players. Values come from a small
// range so deletes and finds often hit, and duplicates appear.
import fc from "fast-check";

import {
  FASTSLOW_MAX_VALUES,
  LIST_OPS_MAX_OPS,
  LIST_OPS_MAX_START,
  REVERSE_MAX_VALUES,
  type FastSlowInput,
  type ListOp,
  type ListOpsInput,
  type ReverseInput,
} from "@/lib/guide/traces/list";

const small = fc.integer({ min: 0, max: 9 });

export const listOpArb: fc.Arbitrary<ListOp> = fc.oneof(
  { weight: 4, arbitrary: fc.record({ kind: fc.constant("insert" as const), index: fc.integer({ min: 0, max: 10 }), value: small }) },
  { weight: 3, arbitrary: fc.record({ kind: fc.constant("delete" as const), value: small }) },
  { weight: 2, arbitrary: fc.record({ kind: fc.constant("find" as const), value: small }) },
);

export const listOpsArb: fc.Arbitrary<ListOpsInput> = fc.record({
  start: fc.array(small, { maxLength: LIST_OPS_MAX_START }),
  ops: fc.array(listOpArb, { minLength: 1, maxLength: LIST_OPS_MAX_OPS }),
});

/** Full value range, for parse / format round trips. */
export const listOpsWideArb: fc.Arbitrary<ListOpsInput> = fc.record({
  start: fc.array(fc.integer({ min: -99, max: 999 }), { maxLength: LIST_OPS_MAX_START }),
  ops: fc.array(
    fc.oneof(
      fc.record({ kind: fc.constant("insert" as const), index: fc.integer({ min: 0, max: 999 }), value: fc.integer({ min: -99, max: 999 }) }),
      fc.record({ kind: fc.constant("delete" as const), value: fc.integer({ min: -99, max: 999 }) }),
      fc.record({ kind: fc.constant("find" as const), value: fc.integer({ min: -99, max: 999 }) }),
    ),
    { minLength: 1, maxLength: LIST_OPS_MAX_OPS },
  ),
});

export const reverseArb: fc.Arbitrary<ReverseInput> = fc.record({
  values: fc.array(fc.integer({ min: -99, max: 999 }), { minLength: 1, maxLength: REVERSE_MAX_VALUES }),
});

export const fastSlowArb: fc.Arbitrary<FastSlowInput> = fc
  .array(fc.integer({ min: -99, max: 999 }), { minLength: 1, maxLength: FASTSLOW_MAX_VALUES })
  .chain((values) =>
    fc.record({
      values: fc.constant(values),
      loopTo: fc.oneof(fc.constant(null), fc.integer({ min: 0, max: values.length - 1 })),
    }),
  );
