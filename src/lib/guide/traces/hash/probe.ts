// Generator of "hash.probe": open addressing with linear probing in a fixed
// table of 8 slots. Key k starts at its home slot k mod 8 and moves one slot
// to the right (wrapping from 7 to 0) until it finds itself or an empty slot.
// remove leaves a tombstone so later searches keep probing past it; add reuses
// the first tombstone on its way once it knows the key is not further on.
import type { Counters, ElementId, Role, Trace } from "../../contracts";

import { attachPrompts, listText, plural, recorder, type Candidate } from "./frames";
import { probeHeader } from "./headers";
import { PROBE_CAPACITY, hashOpLabel, slotId, type HashOpsInput, type HashOutput, type ProbeSlot, type ProbeState } from "./types";

export interface ProbeResult {
  readonly slots: ProbeSlot[];
  readonly keys: number[]; // ascending
  /** One entry per op: true / false, or null when add found the table full. */
  readonly outputs: HashOutput[];
}

const TOMB_CHOICES = [
  { id: "stop", label: "Stop: the key is not in the table" },
  { id: "skip", label: "Skip it and probe the next slot" },
  { id: "found", label: "Report the key as found" },
];

export function generateProbe(input: HashOpsInput): Trace<ProbeState, ProbeResult> {
  const n = PROBE_CAPACITY;
  const slots: ProbeSlot[] = Array.from({ length: n }, () => null);
  let op: string | null = null;
  let home: number | null = null;
  let path: number[] = [];
  let out: string | null = null;
  let completed = 0;
  let hashes = 0;
  let probes = 0;
  const outputs: HashOutput[] = [];
  const candidates: Candidate[] = [];

  const count = (pred: (s: ProbeSlot) => boolean) => slots.filter(pred).length;
  const snap = (): ProbeState => ({
    slots: slots.slice(),
    size: count((s) => typeof s === "number"),
    tombstones: count((s) => s === "deleted"),
    op,
    home,
    path: path.slice(),
    out,
    completed,
  });
  const counters = (): Counters => ({ hashes, probes });
  const { drafts, push } = recorder(snap, counters);
  /** Roles for this step: earlier probes visited, then the step's own roles. */
  const rolesWith = (own: Record<ElementId, Role>): Record<ElementId, Role> => {
    const r: Record<ElementId, Role> = {};
    for (const p of path) r[slotId(p)] = "visited";
    return { ...r, ...own };
  };
  const nextText = (i: number) => (i === n - 1 ? "wrap around to slot 0" : "try the next slot");

  push({
    roles: {},
    line: null,
    phase: "Start",
    narration: `We run ${plural(input.ops.length, "op")} on a table of ${n} slots with linear probing. Key k starts at slot k mod ${n} and moves right until it finds itself or an empty slot.`,
    key: true,
  });

  input.ops.forEach((o) => {
    const key = o.key;
    op = hashOpLabel(o);
    out = null;
    path = [];
    const h = key % n;
    home = h;
    hashes++;
    const start = push({
      roles: { [slotId(h)]: "current" },
      line: "probe.hash",
      phase: "Hash the key",
      narration: `${op}: ${key} mod ${n} = ${h}, so the probe starts at slot ${h}, the home slot of ${key}.`,
      quiet: `Hash the key: its remainder modulo ${n} is the home slot where probing starts.`,
    });

    let i = h;
    let free: number | null = null;
    let stopped = false; // reached an empty slot
    let done = false; // the op finished inside the loop
    const taken: number[] = [];
    for (let step = 0; step < n && !done && !stopped; step++) {
      probes++;
      path.push(i);
      const slot = slots[i] as ProbeSlot;
      const here = slotId(i);
      if (slot === null) {
        stopped = true;
        if (o.kind === "add") {
          push({
            roles: rolesWith({ [here]: "current" }),
            line: "probe.empty",
            phase: "Empty slot",
            narration: `Slot ${i} is empty, so ${key} is not in the table: the probe stops here.`,
            quiet: "This slot is empty, so the key is not in the table: the probe stops here.",
          });
        } else {
          out = "not found";
          completed++;
          outputs.push(false);
          done = true;
          push({
            roles: rolesWith({ [here]: "current" }),
            line: "probe.empty",
            phase: "Empty slot",
            narration: `Slot ${i} is empty, so ${key} is not in the table: ${o.kind} returns false.`,
            quiet: `This slot is empty, so the key is not in the table: ${o.kind} returns false.`,
          });
        }
        break;
      }
      if (slot === "deleted") {
        if (o.kind === "add") {
          const first = free === null;
          if (first) free = i;
          push({
            roles: rolesWith({ [here]: "current" }),
            line: "probe.tomb",
            phase: "Tombstone",
            narration: first
              ? `Slot ${i} holds a tombstone. Remember it as a free slot, but keep probing: ${key} might sit further on.`
              : `Slot ${i} holds another tombstone: ${nextText(i)}.`,
            quiet: "A tombstone: remember it as a free slot, but keep probing, since the key might sit further on.",
          });
        } else {
          candidates.push({
            frame: drafts.length,
            prompt: {
              id: "probe-tombstone",
              question: `${op}: slot ${i} holds a tombstone, a removed key. What does ${o.kind} do there?`,
              choices: TOMB_CHOICES,
              answerId: "skip",
              explain: `A tombstone is not an empty slot. ${key} may have been placed past it before that key was removed, so the search must go on; only an empty slot proves ${key} is absent.`,
            },
          });
          push({
            roles: rolesWith({ [here]: "current" }),
            line: "probe.compare",
            phase: "Tombstone",
            narration: `Slot ${i} holds a tombstone: skip it and ${nextText(i)}. Only an empty slot ends the search.`,
            quiet: "A tombstone: skip it and keep probing. Only an empty slot ends the search.",
          });
        }
        i = (i + 1) % n;
        continue;
      }
      if (slot === key) {
        done = true;
        if (o.kind === "add") {
          out = "already there";
          completed++;
          outputs.push(false);
          push({
            roles: rolesWith({ [here]: "done" }),
            line: "probe.exists",
            phase: "Already there",
            narration: `Slot ${i} holds ${key}: it is already in the table, so add changes nothing and returns false.`,
            quiet: "The key is already in the table, so add changes nothing and returns false.",
          });
        } else if (o.kind === "find") {
          out = "found";
          completed++;
          outputs.push(true);
          push({
            roles: rolesWith({ [here]: "done" }),
            line: "probe.hit",
            phase: "Found",
            narration: `Slot ${i} holds ${key}: find returns true after ${plural(path.length, "probe")}.`,
            quiet: "The slot holds the key: find returns true.",
          });
        } else {
          slots[i] = "deleted";
          out = "removed";
          completed++;
          outputs.push(true);
          push({
            roles: rolesWith({ [here]: "removed" }),
            line: "probe.unlink",
            phase: "Leave a tombstone",
            narration: `Slot ${i} holds ${key}. Replace it with a tombstone, not an empty slot: keys placed after it must stay reachable.`,
            quiet: "Replace the key with a tombstone, not an empty slot, so keys placed after it stay reachable.",
          });
        }
        break;
      }
      taken.push(i);
      push({
        roles: rolesWith({ [here]: "compared" }),
        line: "probe.compare",
        phase: "Probe",
        narration: `Slot ${i} holds ${slot}, not ${key}: ${nextText(i)}.`,
        quiet: "The slot holds a different key: try the next slot.",
      });
      i = (i + 1) % n;
    }
    if (done) return;

    if (o.kind !== "add") {
      out = "not found";
      completed++;
      outputs.push(false);
      push({
        roles: rolesWith({}),
        line: "probe.miss",
        phase: "Not found",
        narration: `All ${n} slots probed without an empty one and without ${key}: ${o.kind} returns false.`,
        quiet: `Every slot was probed without finding the key: ${o.kind} returns false.`,
      });
      return;
    }
    if (!stopped && free === null) {
      out = "table full";
      completed++;
      outputs.push(null);
      push({
        roles: rolesWith({ [slotId(h)]: "error" }),
        line: "probe.full",
        phase: "Table full",
        narration: `All ${n} slots hold keys: there is nowhere to put ${key}. Our code raises an error; a real table grows long before this.`,
        quiet: "Every slot holds a key, so there is nowhere to put this one. Our code raises an error.",
      });
      return;
    }
    const t = free ?? i;
    const reused = free !== null;
    slots[t] = key;
    out = "added";
    completed++;
    outputs.push(true);
    push({
      roles: rolesWith({ [slotId(t)]: "new" }),
      line: "probe.place",
      phase: "Place",
      narration: reused
        ? `Put ${key} in slot ${t}, the first tombstone on its way: the tombstone is reused.`
        : `Put ${key} in slot ${t}${t === h ? ", its home slot" : `, ${plural((t - h + n) % n, "slot")} after its home`}.`,
      quiet: reused ? "Put the key in the first tombstone on its way." : "Put the key in the empty slot where the probe stopped.",
    });
    const dist = (t - h + n) % n;
    if (!reused && dist >= 2) {
      const ids = [h, (h + 1) % n, t];
      candidates.push({
        frame: start,
        prompt: {
          id: "probe-land",
          question: `${op} runs next: ${key} mod ${n} = ${h}. In which slot will ${key} end up?`,
          choices: ids.map((s) => ({ id: `s${s}`, label: String(s) })),
          answerId: `s${t}`,
          explain: `Slot${taken.length === 1 ? "" : "s"} ${listText(taken)} ${taken.length === 1 ? "is" : "are"} taken, so linear probing moves right one slot at a time${
            t < h ? ", wrapping from 7 to 0," : ""
          } until slot ${t}, the first empty one.`,
        },
      });
    }
  });

  op = null;
  home = null;
  path = [];
  out = null;
  const keys = slots.filter((s): s is number => typeof s === "number").sort((a, b) => a - b);
  const tombs = slots.filter((s) => s === "deleted").length;
  push({
    roles: {},
    line: null,
    phase: "Done",
    narration: `Done after ${plural(input.ops.length, "op")}. ${keys.length ? `The table holds ${listText(keys)}` : "The table holds no keys"}${
      tombs ? `, plus ${plural(tombs, "tombstone")}` : ""
    }.`,
    key: true,
  });

  // Prompts in the order they appear in the trace.
  const ordered = candidates.slice().sort((a, b) => a.frame - b.frame);
  const frames = attachPrompts(drafts, ordered, (s) => probeHeader(s), 2);
  return { vizId: "hash.probe", frames, result: { slots: slots.slice(), keys, outputs } };
}
