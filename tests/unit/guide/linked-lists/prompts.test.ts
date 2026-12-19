// Prompts of list.ops, list.reverse and list.fastslow do not reveal their
// answer on the frame shown while they are open (narration, phase, header).
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { FastSlowRenderer } from "@/components/guide/viz/list/FastSlowRenderer";
import { OpsRenderer } from "@/components/guide/viz/list/OpsRenderer";
import { ReverseRenderer } from "@/components/guide/viz/list/ReverseRenderer";
import type { VizModel } from "@/lib/guide/contracts";
import { numRuns } from "@/lib/guide/testing/fc";
import {
  FASTSLOW_PRESETS,
  LIST_OPS_PRESETS,
  REVERSE_PRESETS,
  listFastSlowModel,
  listOpsModel,
  listReverseModel,
} from "@/lib/guide/traces/list";

import { promptCount, promptLeaks } from "../complexity-basics/prompt-check";
import { screenLeaks } from "../stacks/screen-check";

import { fastSlowArb, listOpsArb, reverseArb } from "./arbitraries";

const CASES: [VizModel<unknown, unknown>, readonly unknown[], fc.Arbitrary<unknown>, Parameters<typeof screenLeaks>[1]][] = [
  [listOpsModel as VizModel<unknown, unknown>, LIST_OPS_PRESETS.map((p) => p.value), listOpsArb, OpsRenderer as never],
  [listReverseModel as VizModel<unknown, unknown>, REVERSE_PRESETS.map((p) => p.value), reverseArb, ReverseRenderer as never],
  [listFastSlowModel as VizModel<unknown, unknown>, FASTSLOW_PRESETS.map((p) => p.value), fastSlowArb, FastSlowRenderer as never],
];

describe("AC-G-LL-7 linked-list prompts give nothing away", () => {
  for (const [model, presets, arb, Renderer] of CASES) {
    it(`${model.id}: default input and every preset (narration, phase and header)`, () => {
      let prompts = 0;
      for (const input of [model.defaultInput, ...presets]) {
        const t = model.generate(input);
        prompts += promptCount(t);
        expect(promptLeaks(t)).toEqual([]);
        expect(screenLeaks(t, Renderer, () => [])).toEqual([]);
      }
      expect(prompts).toBeGreaterThan(0);
      expect(promptCount(model.generate(model.defaultInput))).toBeGreaterThan(0);
    });

    it(`${model.id}: random inputs (narration and phase)`, () => {
      fc.assert(
        fc.property(arb, (input) => {
          expect(promptLeaks(model.generate(input))).toEqual([]);
        }),
        { numRuns: numRuns(200) },
      );
    });
  }
});
