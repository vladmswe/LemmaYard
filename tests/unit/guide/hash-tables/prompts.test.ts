// Prompts of hash.chain, hash.resize and hash.probe do not reveal their answer
// on the frame shown while they are open: not in its narration or phase, not
// in the figure header, and not as the highlighted target (S2a).
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ChainRenderer } from "@/components/guide/viz/hash/ChainRenderer";
import { ProbeRenderer } from "@/components/guide/viz/hash/ProbeRenderer";
import type { VizModel } from "@/lib/guide/contracts";
import { numRuns } from "@/lib/guide/testing/fc";
import {
  CHAIN_PRESETS,
  PROBE_PRESETS,
  RESIZE_PRESETS,
  hashChainModel,
  hashProbeModel,
  hashResizeModel,
  type ChainState,
  type ProbeState,
} from "@/lib/guide/traces/hash";

import { promptCount, promptLeaks } from "../complexity-basics/prompt-check";
import { screenLeaks } from "../stacks/screen-check";

import { hashInputArb } from "./arbitraries";

const CASES: [VizModel<unknown, unknown>, readonly unknown[]][] = [
  [hashChainModel as VizModel<unknown, unknown>, CHAIN_PRESETS.map((p) => p.value)],
  [hashResizeModel as VizModel<unknown, unknown>, RESIZE_PRESETS.map((p) => p.value)],
  [hashProbeModel as VizModel<unknown, unknown>, PROBE_PRESETS.map((p) => p.value)],
];

/** Chain: the bucket of the op on screen (it would answer "which bucket"). Probe: the slot being probed. */
const chainShown = (s: ChainState) => (s.bucket === null ? [] : [String(s.bucket)]);
const probeShown = (s: ProbeState) => (s.path.length ? [String(s.path.at(-1))] : []);

describe("hash tables prompts give nothing away", () => {
  for (const [model, presets] of CASES) {
    it(`${model.id}: default input and every preset`, () => {
      let prompts = 0;
      for (const input of [model.defaultInput, ...presets]) {
        const t = model.generate(input);
        prompts += promptCount(t);
        expect(promptLeaks(t)).toEqual([]);
      }
      expect(prompts).toBeGreaterThan(0);
      expect(promptCount(model.generate(model.defaultInput))).toBeGreaterThanOrEqual(1);
    });
  }

  it("the header and the highlighted bucket or slot of the frame on screen do not give the answer", () => {
    for (const m of [hashChainModel, hashResizeModel]) {
      for (const input of [m.defaultInput, ...CHAIN_PRESETS.map((p) => p.value), ...RESIZE_PRESETS.map((p) => p.value)]) {
        expect(screenLeaks(m.generate(input), ChainRenderer, chainShown)).toEqual([]);
      }
    }
    for (const input of [hashProbeModel.defaultInput, ...PROBE_PRESETS.map((p) => p.value)]) {
      expect(screenLeaks(hashProbeModel.generate(input), ProbeRenderer, probeShown)).toEqual([]);
    }
  });

  it("random scripts never leak through narration, phase or header", () => {
    fc.assert(
      fc.property(hashInputArb, (input) => {
        for (const m of [hashChainModel, hashProbeModel] as VizModel<unknown, unknown>[]) {
          const t = m.generate(input);
          expect(promptLeaks(t)).toEqual([]);
        }
        expect(screenLeaks(hashChainModel.generate(input), ChainRenderer, () => [])).toEqual([]);
        expect(screenLeaks(hashProbeModel.generate(input), ProbeRenderer, () => [])).toEqual([]);
      }),
      { numRuns: numRuns(100) },
    );
  });

  it("hash.chain: the frame before the bucket question does not name bucket 4", () => {
    const t = hashChainModel.generate(hashChainModel.defaultInput);
    const k = t.frames.findIndex((f) => f.prompt);
    expect(t.frames[k - 1]!.narration).toBe("5 is not there yet: append it to bucket 5's chain. 2 keys in 8 buckets: load factor 0.25.");
  });
});
