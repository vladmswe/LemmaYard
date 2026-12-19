// hash.chain and hash.resize: S1 (contract), S2 (reference + per-frame
// invariant), thresholds (6 keys stay in 8 buckets, the 7th grows to 16),
// S3 (golden default traces), input parsing, text alternatives and the
// static-markup renderer check. AC-G-HT-3, AC-G-HT-4.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { ChainRenderer } from "@/components/guide/viz/hash/ChainRenderer";
import { chainGeometry } from "@/components/guide/viz/hash/chain-layout";
import { hashChain, hashResize } from "@/components/guide/viz/hash/defs";
import { MAX_FRAMES, type Frame } from "@/lib/guide/contracts";
import { numRuns } from "@/lib/guide/testing/fc";
import { expectTraceValid } from "@/lib/guide/testing/trace-invariants";
import {
  CHAIN_PRESETS,
  HASH_MAX_OPS,
  RESIZE_PRESETS,
  chainHeader,
  chainTable,
  hashChainModel,
  hashResizeModel,
  randomChainInput,
  type ChainResult,
  type ChainState,
  type HashOp,
  type HashOpsInput,
} from "@/lib/guide/traces/hash";
import { refBuckets, refCapacity, runSetRef } from "@/lib/guide/traces/hash/reference";

import { checkRenderer } from "../complexity-basics/render-check";

import { hashBoundaryArb, hashInputArb } from "./arbitraries";

const add = (keys: readonly number[]): HashOp[] => keys.map((key) => ({ kind: "add", key }));
const keysOf = (s: ChainState) => s.buckets.flatMap((c) => c.map((it) => it.key)).sort((a, b) => a - b);

/** Survivors in the order they were added (the order every chain keeps). */
function addOrder(input: HashOpsInput): number[] {
  const order: number[] = [];
  for (const op of input.ops) {
    if (op.kind === "add" && !order.includes(op.key)) order.push(op.key);
    if (op.kind === "remove" && order.includes(op.key)) order.splice(order.indexOf(op.key), 1);
  }
  return order;
}

/** Largest number of keys the set ever holds: the table only grows, so this decides its size. */
function maxLiveKeys(input: HashOpsInput): number {
  let max = 0;
  const live = new Set<number>();
  for (const op of input.ops) {
    if (op.kind === "add") live.add(op.key);
    if (op.kind === "remove") live.delete(op.key);
    max = Math.max(max, live.size);
  }
  return max;
}

/** Per-frame invariant: every key sits in its bucket for the current (or, while pending, the old) size. */
function checkFrames(input: HashOpsInput, frames: readonly Frame<ChainState>[]) {
  const ref = runSetRef(input);
  let seen = 0;
  for (const f of frames) {
    const s = f.state;
    expect(s.buckets).toHaveLength(s.capacity);
    const pending = new Set(s.pending);
    const all = s.buckets.flat();
    expect(new Set(all.map((it) => it.key)).size, f.narration).toBe(all.length);
    expect(s.size).toBe(all.length);
    s.buckets.forEach((chain, b) => {
      for (const it of chain) {
        const m = pending.has(it.id) ? (s.oldCapacity as number) : s.capacity;
        expect(it.key % m, `${it.key} in bucket ${b}: ${f.narration}`).toBe(b);
      }
    });
    if (s.pending.length) expect(s.oldCapacity).toBe(s.capacity / 2);
    if (s.completed > seen) {
      seen = s.completed;
      expect(keysOf(s), f.narration).toEqual(ref[seen - 1]!.keys);
    }
  }
  expect(seen).toBe(input.ops.length);
}

function agreesWithReference(input: HashOpsInput) {
  for (const model of [hashChainModel, hashResizeModel]) {
    const t = model.generate(input);
    const r = t.result as ChainResult;
    const ref = runSetRef(input);
    expect(r.outputs).toEqual(ref.map((x) => x.out));
    expect(r.keys).toEqual(ref.at(-1)!.keys);
    expect(r.capacity).toBe(refCapacity(maxLiveKeys(input)));
    expect(r.buckets).toEqual(refBuckets(addOrder(input), r.capacity));
    expect(t.frames.at(-1)!.counters.resizes).toBe(Math.log2(r.capacity / 8));
    checkFrames(input, t.frames);
  }
}

describe("AC-G-HT-3 hash.chain / hash.resize (S1: generator contract)", () => {
  it("default inputs, every preset and the random preset", () => {
    for (const model of [hashChainModel, hashResizeModel]) {
      const inputs = [model.defaultInput, ...CHAIN_PRESETS.map((p) => p.value), ...RESIZE_PRESETS.map((p) => p.value), randomChainInput(1), randomChainInput(2)];
      for (const input of inputs) expectTraceValid(model.generate(input), model, { input });
    }
  });

  it("200 random inputs (property) and 200 threshold scripts", () => {
    fc.assert(
      fc.property(hashInputArb, (input) => {
        const t = hashChainModel.generate(input);
        expectTraceValid(t, hashChainModel, { input });
        expect(t.frames.length).toBeLessThanOrEqual(MAX_FRAMES);
      }),
      { numRuns: numRuns(200) },
    );
    fc.assert(fc.property(hashBoundaryArb, (input) => expectTraceValid(hashResizeModel.generate(input), hashResizeModel, { input })), {
      numRuns: numRuns(200),
    });
  });
});

describe("hash.chain (S2: reference agreement and per-frame invariant)", () => {
  it("outputs, keys, capacity and chains equal the reference on random scripts", () => {
    fc.assert(fc.property(hashInputArb, agreesWithReference), { numRuns: numRuns(200) });
  });
  it("the same holds for threshold scripts", () => {
    fc.assert(fc.property(hashBoundaryArb, agreesWithReference), { numRuns: numRuns(200) });
  });
  it("and for every preset", () => {
    for (const p of [...CHAIN_PRESETS, ...RESIZE_PRESETS]) agreesWithReference(p.value);
  });
});

describe("AC-G-HT-4 hash.chain thresholds (golden, both sides)", () => {
  const run = (keys: number[]) => hashChainModel.generate({ ops: add(keys) });

  it("6 keys stay in 8 buckets (load 0.75); the 7th grows to 16 and rehashes all 6", () => {
    const six = run([1, 2, 3, 4, 5, 6]);
    expect((six.result as ChainResult).capacity).toBe(8);
    expect(six.frames.at(-1)!.counters).toMatchObject({ resizes: 0, moves: 0 });
    const seven = run([1, 2, 3, 4, 5, 6, 7]);
    expect((seven.result as ChainResult).capacity).toBe(16);
    expect(seven.frames.at(-1)!.counters).toMatchObject({ resizes: 1, moves: 6 });
  });

  it("12 keys stay in 16 buckets; a remove delays growth", () => {
    expect((run(Array.from({ length: 12 }, (_, k) => k)).result as ChainResult).capacity).toBe(16);
    const t = hashChainModel.generate({ ops: [...add([1, 2, 3, 4, 5, 6]), { kind: "remove", key: 1 }, ...add([7])] });
    expect((t.result as ChainResult).capacity).toBe(8);
  });

  it("adding a key that is already there never grows the table", () => {
    const t = hashChainModel.generate({ ops: add([1, 2, 3, 4, 5, 6, 6]) });
    expect((t.result as ChainResult).capacity).toBe(8);
    expect((t.result as ChainResult).outputs.at(-1)).toBe(false);
    expect(t.frames.some((f) => f.line === "chain.grow")).toBe(false);
  });

  it("the grow frame shows the new buckets with every key still pending, then one frame per non-empty old bucket", () => {
    const t = hashResizeModel.generate(hashResizeModel.defaultInput);
    const k = t.frames.findIndex((f) => f.line === "chain.grow");
    const g = t.frames[k]!.state;
    expect([g.capacity, g.oldCapacity, g.pending.length]).toEqual([16, 8, 6]);
    expect(Object.values(t.frames[k]!.roles)).toEqual(Array(8).fill("new"));
    const rehash = t.frames.filter((f) => f.line === "chain.rehash");
    expect(rehash.map((f) => f.narration.match(/old bucket (\d+)/)![1])).toEqual(["1", "4", "6", "7"]);
    expect(rehash.at(-1)!.state.pending).toEqual([]);
    expect(t.frames[k + rehash.length + 1]!.line).toBe("chain.hash");
    expect(t.frames[k + rehash.length + 1]!.phase).toBe("Hash again");
  });

  it("keys keep their element ids through a rehash (so they glide)", () => {
    const t = hashResizeModel.generate(hashResizeModel.defaultInput);
    const before = t.frames.find((f) => f.line === "chain.grow")!.state;
    const after = t.frames.at(-1)!.state;
    const id = (s: ChainState, key: number) => s.buckets.flat().find((it) => it.key === key)!.id;
    for (const key of [17, 25, 4, 12, 30, 7]) expect(id(after, key)).toBe(id(before, key));
  });

  it("remove draws the unlinked key at its old place for one frame", () => {
    const t = hashChainModel.generate(hashChainModel.defaultInput);
    const f = t.frames.find((x) => x.line === "chain.unlink")!;
    expect(f.state.removed).toMatchObject({ bucket: 4, pos: 0, item: { key: 12 } });
    expect(Object.values(f.roles)).toEqual(["removed"]);
  });
});

describe("hash.chain / hash.resize (S3: default traces)", () => {
  it("hash.chain asks which bucket add 20 goes to (4), on its hash frame", () => {
    const t = hashChainModel.generate(hashChainModel.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.question, f.prompt!.answerId]);
    expect(prompts).toEqual([["chain-bucket", "add 20 runs next, with 8 buckets. Which bucket does 20 go to?", "b4"]]);
    const k = t.frames.findIndex((f) => f.prompt);
    expect(t.frames[k]!.line).toBe("chain.hash");
    expect(t.frames[k]!.prompt!.choices.map((c) => c.label)).toEqual(["0", "2", "4"]);
    expect(t.result).toEqual({
      keys: [5, 7, 20],
      capacity: 8,
      buckets: [[], [], [], [], [20], [5], [], [7]],
      outputs: [true, true, true, true, true, false, true, true],
    });
    expect(t.frames.at(-1)!.counters).toEqual({ hashes: 8, comparisons: 7, resizes: 0, moves: 0 });
  });

  it("hash.resize asks where 25 goes before old bucket 1 is rehashed (9)", () => {
    const t = hashResizeModel.generate(hashResizeModel.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.answerId]);
    expect(prompts).toEqual([["chain-rehash", "b9"]]);
    const f = t.frames.find((x) => x.prompt)!;
    expect(f.prompt!.question).toBe("Bucket 1 is rehashed next. With 16 buckets, which bucket does 25 go to?");
    expect(f.state.buckets[9]!.map((it) => it.key)).toEqual([25]);
    expect(t.frames.at(-1)!.counters).toEqual({ hashes: 15, comparisons: 5, resizes: 1, moves: 6 });
    expect((t.result as ChainResult).buckets[1]).toEqual([17, 33]);
  });
});

describe("hash.chain input", () => {
  const spec = hashChainModel.input!;
  it("parse(format(v)) equals v", () => {
    for (const v of [hashChainModel.defaultInput, hashResizeModel.defaultInput, ...CHAIN_PRESETS.map((p) => p.value), randomChainInput(7)]) {
      expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    }
    expect(spec.format(hashChainModel.defaultInput)).toBe("add 12, add 5, add 20, add 7, find 20, find 28, remove 12, find 20");
    fc.assert(
      fc.property(hashInputArb, (v) => {
        expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
        expect(spec.format(v).length).toBeLessThanOrEqual(spec.maxLength);
      }),
      { numRuns: numRuns(200) },
    );
  });

  it("rejects malformed scripts with a message", () => {
    expect(spec.parse("add")).toMatchObject({ ok: false, error: expect.stringMatching(/takes 1 argument/) });
    expect(spec.parse("put 3")).toMatchObject({ ok: false, error: expect.stringMatching(/not one of add, find, remove/) });
    expect(spec.parse("add 100")).toMatchObject({ ok: false, error: expect.stringMatching(/out of range/) });
    expect(spec.parse("add -1")).toMatchObject({ ok: false, error: expect.stringMatching(/out of range/) });
    expect(spec.parse(Array(HASH_MAX_OPS + 1).fill("find 1").join(", "))).toMatchObject({ ok: false, error: expect.stringMatching(/Too many ops/) });
  });
});

describe("hash.chain text alternatives, header and defs", () => {
  it("describe(), toTable() and the header name chains, load factor and the rehash in progress", () => {
    const t = hashResizeModel.generate(hashResizeModel.defaultInput);
    const grow = t.frames.find((f) => f.line === "chain.grow")!.state;
    expect(hashResizeModel.describe(grow)).toBe(
      "Hash set with 16 buckets and 6 keys, load factor 0.38. Non-empty buckets, chain order: bucket 1: 17, 25; bucket 4: 4, 12; bucket 6: 30; bucket 7: 7. Rehashing from 8 buckets; 6 keys still to move.",
    );
    expect(chainHeader(grow)).toEqual(["6 keys · 16 buckets · load 0.38", "add 33 · rehashing into 16"]);
    expect(chainTable(grow).rows[1]).toEqual([1, "17 → 25", "not rehashed yet"]);
    expect(hashChain.model).toBe(hashChainModel);
    expect(hashResize.model).toBe(hashResizeModel);
  });

  it("chooses a row of buckets when it fits, else a column with wrapped chains", () => {
    const s = hashChainModel.generate(hashChainModel.defaultInput).frames.at(-1)!.state;
    expect(chainGeometry(s, 390, false).orientation).toBe("row");
    const big = hashResizeModel.generate(hashResizeModel.defaultInput).frames.at(-1)!.state;
    expect(chainGeometry(big, 390, false).orientation).toBe("column");
    expect(chainGeometry(big, 1040, false).orientation).toBe("row");
    const long = hashChainModel.generate({ ops: add([0, 8, 16, 24, 32, 40]) }).frames.at(-1)!.state;
    const narrow = chainGeometry(long, 288, false);
    expect(narrow.orientation).toBe("column");
    expect(new Set(narrow.items.map((i) => i.y)).size).toBe(2); // the chain of 6 wraps onto a second line at 288 px
    expect(chainGeometry(long, 390, false).orientation).toBe("row");
  });
});

describe("AC-G-HT-5: ChainRenderer static markup", () => {
  it("every frame of every preset at 288/390/640/1040 px and as a thumbnail", () => {
    const inputs = [
      hashChainModel.defaultInput,
      hashResizeModel.defaultInput,
      ...CHAIN_PRESETS.map((p) => p.value),
      ...RESIZE_PRESETS.map((p) => p.value),
      { ops: add([0, 16, 32, 48, 64, 80, 96, 1, 2, 3, 4, 99]) },
    ];
    expect(checkRenderer(hashChainModel, ChainRenderer, inputs)).toEqual([]);
  }, 60_000);
});
