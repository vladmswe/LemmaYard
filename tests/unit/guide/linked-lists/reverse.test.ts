// list.reverse: contract, reference agreement, per-frame invariant (the
// turned part and the rest always account for every node), default trace,
// input, text alternatives and the renderer check.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ReverseRenderer } from "@/components/guide/viz/list/ReverseRenderer";
import { numRuns } from "@/lib/guide/testing/fc";
import { expectTraceValid } from "@/lib/guide/testing/trace-invariants";
import {
  NULL_LEFT_ID,
  NULL_RIGHT_ID,
  REVERSE_PRESETS,
  listReverseModel,
  randomReverseInput,
  reverseTable,
  type ReverseInput,
} from "@/lib/guide/traces/list";
import { follow } from "@/lib/guide/traces/list/picture";

import { checkRenderer } from "../complexity-basics/render-check";

import { reverseArb } from "./arbitraries";

const model = listReverseModel;

function check(input: ReverseInput) {
  const t = model.generate(input);
  expectTraceValid(t, model, { input });
  const n = input.values.length;
  expect(t.result).toEqual(input.values.slice().reverse());
  expect(t.frames.at(-1)!.counters).toEqual({ nodesVisited: n, pointerWrites: n });
  for (const f of t.frames) {
    const { prev, curr } = f.pointers ?? {};
    if (prev === undefined || curr === undefined || f.line === "reverse.flip") continue;
    // Between rounds: behind prev the first k values reversed, from curr on the rest in order.
    const k = f.state.flipped;
    const behind = prev === NULL_LEFT_ID ? [] : [f.state.pic.nodes.find((x) => x.id === prev)!.value, ...follow(f.state.pic, prev!)];
    expect(behind, f.narration).toEqual(input.values.slice(0, k).reverse());
    const rest = curr === NULL_RIGHT_ID ? [] : [f.state.pic.nodes.find((x) => x.id === curr)!.value, ...follow(f.state.pic, curr!)];
    expect(rest, f.narration).toEqual(input.values.slice(k));
  }
}

describe("AC-G-LL-2/3 list.reverse (contract, reference, invariant)", () => {
  it("default, presets and random presets", () => {
    for (const input of [model.defaultInput, ...REVERSE_PRESETS.map((p) => p.value), randomReverseInput(1), randomReverseInput(2)]) check(input);
  });
  it("200 random lists (property)", () => {
    fc.assert(fc.property(reverseArb, check), { numRuns: numRuns(200) });
  });
  it("three frames per node: save, flip, advance", () => {
    const t = model.generate({ values: [1, 2, 3] });
    expect(t.frames.map((f) => f.line)).toEqual([
      null,
      ...Array(3).fill(["reverse.save", "reverse.flip", "reverse.advance"]).flat(),
      "reverse.done",
    ]);
  });
});

describe("AC-G-LL-4 list.reverse (S3: default trace)", () => {
  it("asks where the second node points after its flip, then what reverse returns", () => {
    const t = model.generate(model.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.choices.map((c) => c.label), f.prompt!.answerId]);
    expect(prompts).toEqual([
      ["reverse-flip", ["4", "15", "null"], "prev"],
      ["reverse-return", ["4", "23", "null"], "last"],
    ]);
    expect(t.frames).toHaveLength(17);
  });
});

describe("AC-G-LL-5 list.reverse input and text", () => {
  const spec = model.input!;
  it("round trips and rejects bad lists", () => {
    for (const v of [model.defaultInput, ...REVERSE_PRESETS.map((p) => p.value)]) expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    fc.assert(fc.property(reverseArb, (v) => {
      expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    }), { numRuns: numRuns(100) });
    expect(spec.parse("")).toMatchObject({ ok: false });
    expect(spec.parse("1, 2, 3, 4, 5, 6, 7, 8, 9")).toMatchObject({ ok: false });
    expect(spec.parse("1, a")).toMatchObject({ ok: false });
  });
  it("describe() and toTable() name the pointers", () => {
    const t = model.generate(model.defaultInput);
    const s = t.frames.find((f) => f.line === "reverse.flip" && f.state.flipped === 2)!.state;
    expect(model.describe(s)).toBe("Reversing a list of 5 nodes: 2 of 5 next pointers turned around. Pointers: prev at 4, curr at 8, next at 15.");
    expect(reverseTable(s).rows.slice(0, 3)).toEqual([
      ["4", "null", "prev"],
      ["8", "4", "curr"],
      ["15", "16", "next"],
    ]);
    expect(model.describe(t.frames.at(-1)!.state)).toContain("From the new head: 23, 16, 15, 8, 4, then null.");
  });
});

describe("AC-G-LL-6 ReverseRenderer static markup", () => {
  it("every frame of every preset at 288/390/640/1040 px and as a thumbnail", () => {
    const inputs = [model.defaultInput, ...REVERSE_PRESETS.map((p) => p.value), { values: [-99, 999, -99, 999, -99, 999, -99, 999] }];
    expect(checkRenderer(model, ReverseRenderer, inputs)).toEqual([]);
  }, 30_000);
});
