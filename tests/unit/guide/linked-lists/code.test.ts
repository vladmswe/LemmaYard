// AC-G-LL-8: the three snippets carry exactly their model's line ids, and every
// cases file agrees with its generator (code-samples.test.ts runs the snippets
// themselves in Python and JS).
import { describe, expect, it } from "vitest";

import {
  listFastSlowModel,
  listOpsModel,
  listReverseModel,
  type ListOp,
  type ListOpsResult,
} from "@/lib/guide/traces/list";

import { loadCases } from "../helpers/cases";
import { expectLineIdsCovered } from "../helpers/viz-lines";

const isError = (v: unknown) => typeof v === "object" && v !== null && (v as { $error?: boolean }).$error === true;

describe("linked-lists code samples: line ids", () => {
  it("linked_list, reverse and fast_slow carry exactly their model's line ids", () => {
    expectLineIdsCovered(listOpsModel, "linked-lists/linked_list");
    expectLineIdsCovered(listReverseModel, "linked-lists/reverse");
    expectLineIdsCovered(listFastSlowModel, "linked-lists/fast_slow");
  });
});

describe("linked-lists code samples agree with the generators", () => {
  it("linked_list: insert / delete / find / to_list match list.ops", () => {
    const cases = loadCases("linked-lists/linked_list");
    if (cases.kind !== "class") throw new Error("expected a class cases file");
    expect(cases.cases.length).toBeGreaterThanOrEqual(6);
    expect(cases.cases.some((c) => c.expected.some(isError))).toBe(true);
    for (const c of cases.cases) {
      const ops: ListOp[] = [];
      const run = () => listOpsModel.generate({ start: [], ops: ops.length ? ops : [{ kind: "find", value: 0 }] }).result as ListOpsResult;
      c.ops.forEach(([name, ...args], k) => {
        const expected = c.expected[k];
        const where = `${c.name}, op ${k + 1}`;
        if (name === "to_list") {
          expect(ops.length ? run().values : [], where).toEqual(expected);
          return;
        }
        if (name === "insert") ops.push({ kind: "insert", index: args[0] as number, value: args[1] as number });
        else if (name === "delete" || name === "find") ops.push({ kind: name, value: args[0] as number });
        else throw new Error(`unknown op ${name}`);
        const out = run().outputs.at(-1);
        if (isError(expected)) expect(out, where).toBe("error");
        else expect(out, where).toEqual(expected);
      });
    }
  });

  it("reverse: every case equals the list.reverse result", () => {
    const cases = loadCases("linked-lists/reverse");
    if (cases.kind !== "function") throw new Error("expected a function cases file");
    expect(cases.cases.length).toBeGreaterThanOrEqual(6);
    for (const c of cases.cases) {
      const [values] = c.args as [number[]];
      expect(listReverseModel.generate({ values }).result, c.name).toEqual(c.expected);
    }
  });

  it("fast_slow: every case equals the list.fastslow result", () => {
    const cases = loadCases("linked-lists/fast_slow");
    if (cases.kind !== "function") throw new Error("expected a function cases file");
    expect(cases.cases.length).toBeGreaterThanOrEqual(6);
    for (const c of cases.cases) {
      const [values, loopTo] = c.args as [number[], number | null];
      expect(listFastSlowModel.generate({ values, loopTo }).result, c.name).toEqual(c.expected);
    }
  });
});
