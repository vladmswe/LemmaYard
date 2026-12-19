// hash.probe: S1 (contract), S2 (reference + reachability invariant on every
// frame), thresholds (a full table fails, tombstones are skipped and reused,
// wrap-around), S3 (golden default trace), input, text alternatives and the
// static-markup renderer check. AC-G-HT-6.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ProbeRenderer } from "@/components/guide/viz/hash/ProbeRenderer";
import { hashProbe } from "@/components/guide/viz/hash/defs";
import { MAX_FRAMES, type Frame } from "@/lib/guide/contracts";
import { numRuns } from "@/lib/guide/testing/fc";
import { expectTraceValid } from "@/lib/guide/testing/trace-invariants";
import {
  PROBE_PRESETS,
  hashProbeModel,
  probeHeader,
  probeTable,
  randomProbeInput,
  type HashOp,
  type HashOpsInput,
  type ProbeResult,
  type ProbeState,
} from "@/lib/guide/traces/hash";
import { runProbeRef } from "@/lib/guide/traces/hash/reference";

import { checkRenderer } from "../complexity-basics/render-check";

import { hashBoundaryArb, hashInputArb } from "./arbitraries";

const model = hashProbeModel;
const add = (keys: readonly number[]): HashOp[] => keys.map((key) => ({ kind: "add", key }));
const keysOf = (s: ProbeState) => s.slots.filter((x): x is number => typeof x === "number").sort((a, b) => a - b);

/** Every key is reachable: no empty slot between its home slot and its slot. Keys are unique. */
function checkFrames(input: HashOpsInput, frames: readonly Frame<ProbeState>[]) {
  let seen = 0;
  for (const f of frames) {
    const s = f.state;
    const n = s.slots.length;
    const keys = keysOf(s);
    expect(new Set(keys).size).toBe(keys.length);
    expect(s.size).toBe(keys.length);
    s.slots.forEach((k, i) => {
      if (typeof k !== "number") return;
      for (let j = k % n; j !== i; j = (j + 1) % n) expect(s.slots[j], `${k} at ${i}: ${f.narration}`).not.toBeNull();
    });
    if (s.completed > seen) {
      seen = s.completed;
      const after = runProbeRef({ ops: input.ops.slice(0, seen) }).slots;
      expect(s.slots, f.narration).toEqual(after);
    }
  }
  expect(seen).toBe(input.ops.length);
}

function agreesWithReference(input: HashOpsInput) {
  const t = model.generate(input);
  const r = t.result as ProbeResult;
  const ref = runProbeRef(input);
  expect(r.slots).toEqual(ref.slots);
  expect(r.outputs).toEqual(ref.outputs);
  expect(t.frames.at(-1)!.counters.hashes).toBe(input.ops.length);
  // Probes: one per slot visited, at least one per op, at most 8.
  const perOp = t.frames.filter((f) => f.line === "probe.hash").length;
  expect(perOp).toBe(input.ops.length);
  checkFrames(input, t.frames);
}

describe("AC-G-HT-6 hash.probe (S1: generator contract)", () => {
  it("default input, every preset and the random preset", () => {
    for (const input of [model.defaultInput, ...PROBE_PRESETS.map((p) => p.value), randomProbeInput(1), randomProbeInput(2)]) {
      expectTraceValid(model.generate(input), model, { input });
    }
  });

  it("200 random inputs (property) and 200 threshold scripts", () => {
    fc.assert(
      fc.property(hashInputArb, (input) => {
        const t = model.generate(input);
        expectTraceValid(t, model, { input });
        expect(t.frames.length).toBeLessThanOrEqual(MAX_FRAMES);
      }),
      { numRuns: numRuns(200) },
    );
    fc.assert(fc.property(hashBoundaryArb, (input) => expectTraceValid(model.generate(input), model, { input })), { numRuns: numRuns(200) });
  });
});

describe("hash.probe (S2: reference agreement and per-frame invariant)", () => {
  it("slots and outputs equal the reference on random scripts", () => {
    fc.assert(fc.property(hashInputArb, agreesWithReference), { numRuns: numRuns(200) });
  });
  it("the same holds for threshold scripts and every preset", () => {
    fc.assert(fc.property(hashBoundaryArb, agreesWithReference), { numRuns: numRuns(200) });
    for (const p of PROBE_PRESETS) agreesWithReference(p.value);
  });
});

describe("hash.probe thresholds (golden)", () => {
  it("8 keys fill the table; a 9th add fails with an error frame, and find probes all 8 slots", () => {
    const t = model.generate({ ops: [...add([1, 9, 17, 25, 33, 41, 49, 57, 65]), { kind: "find", key: 73 }] });
    const r = t.result as ProbeResult;
    expect(r.outputs.slice(-2)).toEqual([null, false]);
    const full = t.frames.find((f) => f.line === "probe.full")!;
    expect(Object.values(full.roles)).toContain("error");
    expect(t.frames.find((f) => f.line === "probe.miss")!.state.path).toHaveLength(8);
  });

  it("find skips a tombstone; add reuses the first tombstone only when the key is not further on", () => {
    const t = model.generate({ ops: [...add([4, 12, 20]), { kind: "remove", key: 12 }, ...add([20, 28])] });
    expect((t.result as ProbeResult).slots).toEqual([null, null, null, null, 4, 28, 20, null]);
    expect((t.result as ProbeResult).outputs).toEqual([true, true, true, true, false, true]);
    const place = t.frames.filter((f) => f.line === "probe.place").at(-1)!;
    expect(place.narration).toBe("Put 28 in slot 5, the first tombstone on its way: the tombstone is reused.");
  });

  it("a probe wraps from slot 7 to slot 0", () => {
    const t = model.generate({ ops: add([7, 15]) });
    expect((t.result as ProbeResult).slots[0]).toBe(15);
    expect(t.frames.some((f) => f.narration.includes("wrap around to slot 0"))).toBe(true);
    expect(t.frames.find((f) => f.line === "probe.place" && f.state.slots[0] === 15)!.state.path).toEqual([7, 0]);
  });
});

describe("hash.probe (S3: default trace)", () => {
  it("asks where 26 lands (slot 4) and what find does at the tombstone (skip it)", () => {
    const t = model.generate(model.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.answerId, f.line]);
    expect(prompts).toEqual([
      ["probe-land", "s4", "probe.hash"],
      ["probe-tombstone", "skip", "probe.compare"],
    ]);
    expect(t.frames.find((f) => f.prompt)!.prompt!.choices.map((c) => c.label)).toEqual(["2", "3", "4"]);
    expect(t.result).toEqual({
      slots: [15, null, 10, "deleted", 26, null, null, 7],
      keys: [7, 10, 15, 26],
      outputs: [true, true, true, true, true, true, true, false],
    });
    expect(t.frames.at(-1)!.counters).toEqual({ hashes: 8, probes: 18 });
    expect(t.frames.find((f) => f.line === "probe.hit")!.narration).toBe("Slot 4 holds 26: find returns true after 3 probes.");
  });
});

describe("hash.probe input, text alternatives and defs", () => {
  const spec = model.input!;
  it("parse(format(v)) equals v", () => {
    for (const v of [model.defaultInput, ...PROBE_PRESETS.map((p) => p.value), randomProbeInput(3)]) {
      expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    }
  });

  it("describe(), toTable() and the header name slots, tombstones and the probe path", () => {
    const t = model.generate(model.defaultInput);
    const f = t.frames.find((x) => x.prompt?.id === "probe-tombstone")!.state;
    expect(model.describe(f)).toBe(
      "Linear probing table of 8 slots, 2 keys and 1 tombstone. Slots 0 to 7: empty, empty, 10, tombstone, 26, empty, empty, empty. This op probed slots 2, 3.",
    );
    expect(probeHeader(f)).toEqual(["2 keys · 1 tombstone · 8 slots", "find 26 · home 2"]);
    expect(probeTable(f).rows[2]).toEqual([2, "10", "home slot, probed"]);
    expect(hashProbe.model).toBe(model);
  });
});

describe("AC-G-HT-5: ProbeRenderer static markup", () => {
  it("every frame of every preset at 288/390/640/1040 px and as a thumbnail", () => {
    const inputs = [model.defaultInput, ...PROBE_PRESETS.map((p) => p.value), randomProbeInput(9)];
    expect(checkRenderer(model, ProbeRenderer, inputs)).toEqual([]);
  }, 60_000);
});
