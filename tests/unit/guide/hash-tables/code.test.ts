// AC-G-HT-7: the two snippets carry exactly their models' line ids, and every
// cases file agrees with its generator (code-samples.test.ts runs the snippets
// themselves in Python and JS).
import { describe, expect, it } from "vitest";

import {
  hashChainModel,
  hashProbeModel,
  hashResizeModel,
  type ChainResult,
  type HashOp,
  type ProbeResult,
} from "@/lib/guide/traces/hash";

import { loadCases } from "../helpers/cases";
import { expectLineIdsCovered } from "../helpers/viz-lines";

const isError = (v: unknown) => typeof v === "object" && v !== null && (v as { $error?: boolean }).$error === true;

describe("hash tables code samples: line ids", () => {
  it("chained_set serves hash.chain and hash.resize; probing_set serves hash.probe", () => {
    expectLineIdsCovered(hashChainModel, "hash-tables/chained_set");
    expectLineIdsCovered(hashResizeModel, "hash-tables/chained_set");
    expectLineIdsCovered(hashProbeModel, "hash-tables/probing_set");
  });
});

describe("hash tables code samples agree with the generators", () => {
  it("chained_set: add / find / remove / size / capacity / snapshot match hash.chain", () => {
    const cases = loadCases("hash-tables/chained_set");
    if (cases.kind !== "class") throw new Error("expected a class cases file");
    expect(cases.cases.length).toBeGreaterThanOrEqual(6);
    for (const c of cases.cases) {
      const ops: HashOp[] = [];
      const run = () => hashChainModel.generate({ ops }).result as ChainResult;
      c.ops.forEach(([name, ...args], k) => {
        const expected = c.expected[k];
        const where = `${c.name}, op ${k + 1}`;
        if (name === "add" || name === "find" || name === "remove") {
          ops.push({ kind: name, key: args[0] as number });
          expect(run().outputs.at(-1), where).toBe(expected);
        } else if (name === "size") {
          expect(ops.length ? run().keys.length : 0, where).toBe(expected);
        } else if (name === "capacity") {
          expect(ops.length ? run().capacity : 8, where).toBe(expected);
        } else if (name === "snapshot") {
          expect(run().buckets, where).toEqual(expected);
        } else {
          throw new Error(`unknown op ${name}`);
        }
      });
    }
    expect(cases.cases.some((c) => c.ops.some(([n]) => n === "capacity") && c.expected.includes(16))).toBe(true);
  });

  it("probing_set: add / find / remove / slots match hash.probe (a full table raises)", () => {
    const cases = loadCases("hash-tables/probing_set");
    if (cases.kind !== "class") throw new Error("expected a class cases file");
    expect(cases.cases.length).toBeGreaterThanOrEqual(6);
    expect(cases.cases.some((c) => c.expected.some(isError))).toBe(true);
    for (const c of cases.cases) {
      const ops: HashOp[] = [];
      const run = () => hashProbeModel.generate({ ops }).result as ProbeResult;
      c.ops.forEach(([name, ...args], k) => {
        const expected = c.expected[k];
        const where = `${c.name}, op ${k + 1}`;
        if (name === "add" || name === "find" || name === "remove") {
          ops.push({ kind: name, key: args[0] as number });
          const out = run().outputs.at(-1);
          if (isError(expected)) expect(out, where).toBeNull();
          else expect(out, where).toBe(expected);
        } else if (name === "slots") {
          expect(run().slots.map((s) => (s === "deleted" ? "del" : s)), where).toEqual(expected);
        } else {
          throw new Error(`unknown op ${name}`);
        }
      });
    }
  });
});
