// list.fastslow: contract, reference (middle or meeting node), the pointers'
// positions per round, default trace, input, text and the renderer check.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { FastSlowRenderer } from "@/components/guide/viz/list/FastSlowRenderer";
import { numRuns } from "@/lib/guide/testing/fc";
import { expectTraceValid } from "@/lib/guide/testing/trace-invariants";
import {
  FASTSLOW_PRESETS,
  fastSlowTable,
  listFastSlowModel,
  randomFastSlowInput,
  type FastSlowInput,
} from "@/lib/guide/traces/list";
import { refFastSlow } from "@/lib/guide/traces/list/reference";

import { checkRenderer } from "../complexity-basics/render-check";

import { fastSlowArb } from "./arbitraries";

const model = listFastSlowModel;
const index = (id: string | null | undefined) => (id && /^n\d+$/.test(id) ? Number(id.slice(1)) : null);

function check(input: FastSlowInput) {
  const t = model.generate(input);
  expectTraceValid(t, model, { input });
  expect(t.result).toEqual(refFastSlow(input));
  const n = input.values.length;
  const succ = (i: number) => (i + 1 < n ? i + 1 : input.loopTo);
  // After round r, slow is r steps from the head and fast 2r steps (or null).
  for (const f of t.frames.filter((x) => x.line === "fastslow.fast")) {
    const r = f.state.rounds;
    let s: number | null = 0;
    let q: number | null = 0;
    for (let k = 0; k < r; k++) {
      s = succ(s as number);
      q = q === null ? null : succ(q);
      q = q === null ? null : succ(q);
    }
    expect(index(f.pointers?.slow)).toBe(s);
    expect(index(f.pointers?.fast)).toBe(q);
  }
  const rounds = t.frames.at(-1)!.state.rounds;
  expect(rounds).toBeLessThanOrEqual(n);
  expect(t.frames.at(-1)!.state.verdict).toBe(input.loopTo === null ? "end" : "cycle");
}

describe("AC-G-LL-2/3 list.fastslow (contract, reference, positions)", () => {
  it("default, presets and random presets", () => {
    for (const input of [model.defaultInput, ...FASTSLOW_PRESETS.map((p) => p.value), randomFastSlowInput(1), randomFastSlowInput(2)]) check(input);
  });
  it("200 random lists with and without a loop (property)", () => {
    fc.assert(fc.property(fastSlowArb, check), { numRuns: numRuns(200) });
  });
  it("odd and even lengths stop on the (second) middle node", () => {
    expect(model.generate({ values: [1, 2, 3, 4, 5], loopTo: null }).result).toEqual([false, 3]);
    expect(model.generate({ values: [1, 2, 3, 4, 5, 6], loopTo: null }).result).toEqual([false, 4]);
    expect(model.generate({ values: [42], loopTo: 0 }).result).toEqual([true, 42]);
  });
});

describe("AC-G-LL-4 list.fastslow (S3: default trace)", () => {
  it("asks where fast lands when it passes the last node, then whether it lands on slow", () => {
    const t = model.generate(model.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.choices.map((c) => c.label), f.prompt!.answerId]);
    expect(prompts).toEqual([
      ["fastslow-wrap", ["30", "null", "9"], "land"],
      ["fastslow-meet", ["Yes: they meet", "No: fast passes it"], "yes"],
    ]);
    expect(t.result).toEqual([true, 18]);
    expect(t.frames).toHaveLength(10);
  });
});

describe("AC-G-LL-5 list.fastslow input and text", () => {
  const spec = model.input!;
  it("round trips and rejects a bad loop", () => {
    expect(spec.format(model.defaultInput)).toBe("12, 7, 30, 5, 18, 9 loop 2");
    for (const v of [model.defaultInput, ...FASTSLOW_PRESETS.map((p) => p.value)]) expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    fc.assert(fc.property(fastSlowArb, (v) => {
      expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    }), { numRuns: numRuns(100) });
    expect(spec.parse("1, 2, 3 loop 3")).toMatchObject({ ok: false, error: expect.stringMatching(/indices 0 to 2/) });
    expect(spec.parse("1, 2 loop x")).toMatchObject({ ok: false, error: expect.stringMatching(/After 'loop'/) });
    expect(spec.parse("1, 2 LOOP 0")).toEqual({ ok: true, value: { values: [1, 2], loopTo: 0 } });
  });
  it("describe() and toTable() show the loop and the pointers", () => {
    const s = model.generate(model.defaultInput).frames.at(-1)!.state;
    expect(model.describe(s)).toBe(
      "List 12, 7, 30, 5, 18, 9; the last node points back at 30 (index 2). 4 rounds so far. Pointers: slow at 18, fast at 18. The pointers met: there is a cycle.",
    );
    expect(fastSlowTable(s).rows.at(-1)).toEqual(["9", "30", ""]);
  });
});

describe("AC-G-LL-6 FastSlowRenderer static markup", () => {
  it("every frame of every preset at 288/390/640/1040 px and as a thumbnail", () => {
    const inputs = [model.defaultInput, ...FASTSLOW_PRESETS.map((p) => p.value), { values: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10], loopTo: 1 }];
    expect(checkRenderer(model, FastSlowRenderer, inputs)).toEqual([]);
  }, 30_000);
});
