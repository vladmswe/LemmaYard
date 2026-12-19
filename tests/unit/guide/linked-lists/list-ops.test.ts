// list.ops: S1 (contract), S2 (reference + per-frame invariant), thresholds
// (head, end, past the end, missing values), S3 (default trace), input
// parsing, text alternatives and the static-markup renderer check.
import fc from "fast-check";
import { describe, expect, it } from "vitest";

import { OpsRenderer } from "@/components/guide/viz/list/OpsRenderer";
import { listOps } from "@/components/guide/viz/list/defs";
import { MAX_FRAMES, type Frame } from "@/lib/guide/contracts";
import { numRuns } from "@/lib/guide/testing/fc";
import { expectTraceValid } from "@/lib/guide/testing/trace-invariants";
import {
  LIST_OPS_PRESETS,
  SENTINEL_ID,
  listOpsModel,
  listOpsTable,
  randomListOpsInput,
  type ListOpsInput,
  type ListOpsResult,
  type ListOpsState,
} from "@/lib/guide/traces/list";
import { follow } from "@/lib/guide/traces/list/picture";
import { runListRef } from "@/lib/guide/traces/list/reference";

import { checkRenderer } from "../complexity-basics/render-check";

import { listOpsArb, listOpsWideArb } from "./arbitraries";

const model = listOpsModel;

/** Per frame: the pointers from the sentinel spell the list, which is the reference before or after the op in progress. */
function checkFrames(input: ListOpsInput, frames: readonly Frame<ListOpsState>[]) {
  const ref = runListRef(input);
  const after = (k: number) => (k === 0 ? input.start.slice() : ref.lists[k - 1]!);
  let seen = 0;
  for (const f of frames) {
    const s = f.state;
    expect(follow(s.pic, SENTINEL_ID), f.narration).toEqual(s.values);
    expect([JSON.stringify(after(s.completed)), JSON.stringify(after(Math.min(s.completed + 1, input.ops.length)))]).toContain(
      JSON.stringify(s.values),
    );
    if (s.completed > seen) {
      seen = s.completed;
      expect(s.values).toEqual(after(seen));
    }
    // Every box sits on its own slot, except a lifted node, which shares the slot of its successor.
    const slots = s.pic.nodes.filter((n) => !n.lifted).map((n) => n.slot);
    expect(new Set(slots).size).toBe(slots.length);
    expect(Math.max(...slots)).toBe(s.pic.slots - 1);
  }
  expect(seen).toBe(input.ops.length);
}

function agreesWithReference(input: ListOpsInput) {
  const t = model.generate(input);
  const ref = runListRef(input);
  const r = t.result as ListOpsResult;
  expect(r.values).toEqual(ref.values);
  expect(r.outputs).toEqual(ref.outputs);
  const end = t.frames.at(-1)!;
  const inserts = ref.outputs.filter((o, k) => input.ops[k]!.kind === "insert" && o === null).length;
  const deletes = ref.outputs.filter((o) => o === true).length;
  expect(end.counters.pointerWrites).toBe(2 * inserts + deletes);
  expect(end.counters.allocations).toBe(inserts);
  checkFrames(input, t.frames);
}

describe("AC-G-LL-2 list.ops (S1: generator contract)", () => {
  it("default input, every preset and the random preset", () => {
    for (const input of [model.defaultInput, ...LIST_OPS_PRESETS.map((p) => p.value), randomListOpsInput(1), randomListOpsInput(2)]) {
      expectTraceValid(model.generate(input), model, { input });
    }
  });

  it("200 random scripts (property)", () => {
    fc.assert(
      fc.property(listOpsArb, (input) => {
        const t = model.generate(input);
        expectTraceValid(t, model, { input });
        expect(t.frames.length).toBeLessThanOrEqual(MAX_FRAMES);
      }),
      { numRuns: numRuns(200) },
    );
  });
});

describe("AC-G-LL-3 list.ops (S2: reference agreement and per-frame invariant)", () => {
  it("values, outputs and pointer counters equal an array reference", () => {
    fc.assert(fc.property(listOpsArb, agreesWithReference), { numRuns: numRuns(200) });
    for (const p of LIST_OPS_PRESETS) agreesWithReference(p.value);
    agreesWithReference(model.defaultInput);
  });
});

describe("list.ops edge cases (golden)", () => {
  const run = (input: ListOpsInput) => model.generate(input);

  it("insert at index size appends; index size + 1 fails after walking to the last node", () => {
    expect((run({ start: [1, 2], ops: [{ kind: "insert", index: 2, value: 3 }] }).result as ListOpsResult).values).toEqual([1, 2, 3]);
    const t = run({ start: [1, 2], ops: [{ kind: "insert", index: 3, value: 3 }] });
    expect((t.result as ListOpsResult).outputs).toEqual(["error"]);
    const err = t.frames.find((f) => f.line === "list.insert.range")!;
    expect(Object.values(err.roles)).toEqual(["error"]);
    expect(t.frames.filter((f) => f.line === "list.insert.walk")).toHaveLength(2);
    expect(t.frames.some((f) => f.line === "list.insert.new")).toBe(false);
  });

  it("insert into an empty list and delete the head both start from the sentinel", () => {
    const t = run({ start: [], ops: [{ kind: "insert", index: 0, value: 5 }, { kind: "delete", value: 5 }] });
    const attach = t.frames.find((f) => f.line === "list.insert.attach")!;
    const unlink = t.frames.find((f) => f.line === "list.delete.unlink")!;
    expect(attach.pointers?.prev).toBe(SENTINEL_ID);
    expect(unlink.pointers?.prev).toBe(SENTINEL_ID);
    expect(t.frames.at(-1)!.state.values).toEqual([]);
  });

  it("the new node is linked before it is attached, and only then joins the list", () => {
    const t = run(model.defaultInput);
    const k = t.frames.findIndex((f) => f.line === "list.insert.link");
    const link = t.frames[k]!;
    const lifted = link.state.pic.nodes.find((n) => n.lifted)!;
    expect(lifted.value).toBe(5);
    expect(link.state.pic.nodes.find((n) => n.id === lifted.next)?.value).toBe(7);
    expect(link.state.values).toEqual([3, 9, 7]);
    expect(t.frames[k + 1]!.line).toBe("list.insert.attach");
    expect(t.frames[k + 1]!.state.values).toEqual([3, 9, 5, 7]);
  });

  it("an unlinked node stays drawn, faded, until the next op starts", () => {
    const t = run(model.defaultInput);
    const k = t.frames.findIndex((f) => f.line === "list.delete.unlink");
    const removed = Object.entries(t.frames[k]!.roles).filter(([, r]) => r === "removed").map(([id]) => id);
    expect(removed.length).toBe(2); // the node and its arrow
    const nodeId = removed.find((id) => !id.endsWith(".next"))!;
    expect(t.frames[k]!.state.pic.nodes.some((n) => n.id === nodeId)).toBe(true);
    expect(t.frames[k + 1]!.state.pic.nodes.some((n) => n.id === nodeId)).toBe(false);
  });

  it("delete and find take the first of equal values; a missing value walks to the end", () => {
    const t = run({ start: [4, 1, 4], ops: [{ kind: "delete", value: 4 }, { kind: "find", value: 4 }, { kind: "delete", value: 8 }] });
    expect(t.result).toEqual({ values: [1, 4], outputs: [true, 1, false] });
    expect(t.frames.filter((f) => f.line === "list.delete.missing")).toHaveLength(1);
  });
});

describe("AC-G-LL-4 list.ops (S3: default trace)", () => {
  it("asks for the write order, then where the sentinel points after delete 3", () => {
    const t = model.generate(model.defaultInput);
    const prompts = t.frames.filter((f) => f.prompt).map((f) => [f.prompt!.id, f.prompt!.answerId, f.line]);
    expect(prompts).toEqual([
      ["list-insert-order", "node-first", "list.insert.link"],
      ["list-delete-next", "after", "list.delete.unlink"],
    ]);
    const del = t.frames.find((f) => f.prompt?.id === "list-delete-next")!.prompt!;
    expect(del.choices.map((c) => c.label)).toEqual(["9", "3", "null"]);
    expect(t.result).toEqual({ values: [9, 5, 7], outputs: [null, true, 2, false] });
    expect(t.frames).toHaveLength(16);
    expect(t.frames.at(-1)!.counters).toEqual({ nodesVisited: 9, comparisons: 7, pointerWrites: 3, allocations: 1 });
  });
});

describe("AC-G-LL-5 list.ops input", () => {
  const spec = model.input!;
  it("parse(format(v)) equals v", () => {
    expect(spec.format(model.defaultInput)).toBe("3, 9, 7 | insert 2 5, delete 3, find 7, delete 4");
    for (const v of [model.defaultInput, ...LIST_OPS_PRESETS.map((p) => p.value), randomListOpsInput(5)]) {
      expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
    }
    fc.assert(
      fc.property(listOpsWideArb, (v) => {
        expect(spec.parse(spec.format(v))).toEqual({ ok: true, value: v });
        expect(spec.format(v).length).toBeLessThanOrEqual(spec.maxLength);
      }),
      { numRuns: numRuns(200) },
    );
  });

  it("rejects malformed input with a message", () => {
    expect(spec.parse("insert 0 1")).toMatchObject({ ok: false, error: expect.stringMatching(/then \|/) });
    expect(spec.parse("1, x | find 1")).toMatchObject({ ok: false, error: expect.stringMatching(/^Starting list: /) });
    expect(spec.parse("1 | insert 1")).toMatchObject({ ok: false, error: expect.stringMatching(/takes 2 arguments/) });
    expect(spec.parse("1 | insert -1 4")).toMatchObject({ ok: false, error: expect.stringMatching(/0 or more/) });
    expect(spec.parse("1 | push 4")).toMatchObject({ ok: false, error: expect.stringMatching(/not one of insert, delete, find/) });
    expect(spec.parse(`1 | ${Array(9).fill("find 1").join(", ")}`)).toMatchObject({ ok: false, error: expect.stringMatching(/Too many ops/) });
    expect(spec.parse("| insert 0 5")).toEqual({ ok: true, value: { start: [], ops: [{ kind: "insert", index: 0, value: 5 }] } });
  });
});

describe("list.ops text alternatives and defs", () => {
  it("describe() and toTable() follow the pointers", () => {
    const t = model.generate(model.defaultInput);
    const link = t.frames.find((f) => f.line === "list.insert.link")!.state;
    expect(model.describe(link)).toBe(
      "Singly linked list with a sentinel, 3 nodes. From the head: 3, 9, 7, then null. A new node holding 5 is not linked in yet. Pointers: prev at 9.",
    );
    expect(listOpsTable(link).rows).toEqual([
      ["sentinel", "3", ""],
      ["3", "9", ""],
      ["9", "7", "prev"],
      ["5", "7", ""],
      ["7", "null", ""],
    ]);
    expect(listOps.model).toBe(model);
  });
});

describe("AC-G-LL-6 OpsRenderer static markup", () => {
  it("every frame of every preset at 288/390/640/1040 px and as a thumbnail", () => {
    const long: ListOpsInput = { start: [1, 2, 3, 4, 5, 6, 7, 8], ops: [{ kind: "insert", index: 4, value: -99 }, { kind: "delete", value: 8 }] };
    const inputs = [model.defaultInput, ...LIST_OPS_PRESETS.map((p) => p.value), long];
    expect(checkRenderer(model, OpsRenderer, inputs)).toEqual([]);
  }, 30_000);
});
