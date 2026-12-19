// Obviously-correct hash set behaviour used only by tests.
import { CHAIN_START_CAPACITY, PROBE_CAPACITY, type HashOpsInput, type HashOutput, type ProbeSlot } from "./types";

export interface SetRefStep {
  readonly out: HashOutput;
  readonly keys: readonly number[]; // ascending, after the op
}

/** A JS Set is the hash set: add / find / remove answers and the keys after each op. */
export function runSetRef(input: HashOpsInput): SetRefStep[] {
  const set = new Set<number>();
  return input.ops.map((op) => {
    let out: boolean;
    if (op.kind === "add") {
      out = !set.has(op.key);
      set.add(op.key);
    } else if (op.kind === "find") out = set.has(op.key);
    else out = set.delete(op.key);
    return { out, keys: [...set].sort((a, b) => a - b) };
  });
}

/** Bucket count after `adds` distinct keys: doubling from 8 whenever size / m would exceed 3/4. */
export function refCapacity(distinctAdds: number): number {
  let m = CHAIN_START_CAPACITY;
  for (let size = 0; size < distinctAdds; size++) if (4 * (size + 1) > 3 * m) m *= 2;
  return m;
}

/**
 * Chains of a separate-chaining set built from scratch: keys in the order they
 * were added (the order a rehash keeps), each in bucket key mod m.
 */
export function refBuckets(keysInAddOrder: readonly number[], m: number): number[][] {
  const buckets: number[][] = Array.from({ length: m }, () => []);
  for (const k of keysInAddOrder) (buckets[k % m] as number[]).push(k);
  return buckets;
}

/**
 * Linear probing written differently from the generator: a key's slot is
 * found by scanning the probe sequence as a list.
 */
export function runProbeRef(input: HashOpsInput): { slots: ProbeSlot[]; outputs: HashOutput[] } {
  const n = PROBE_CAPACITY;
  const slots: ProbeSlot[] = Array.from({ length: n }, () => null);
  const outputs: HashOutput[] = [];
  for (const op of input.ops) {
    const seq = Array.from({ length: n }, (_, d) => (op.key + d) % n);
    const firstEmpty = seq.findIndex((i) => slots[i] === null);
    const searched = firstEmpty === -1 ? seq : seq.slice(0, firstEmpty);
    const at = searched.find((i) => slots[i] === op.key);
    if (op.kind === "find") outputs.push(at !== undefined);
    else if (op.kind === "remove") {
      if (at !== undefined) slots[at] = "deleted";
      outputs.push(at !== undefined);
    } else if (at !== undefined) outputs.push(false);
    else {
      const tomb = searched.find((i) => slots[i] === "deleted");
      const target = tomb ?? (firstEmpty === -1 ? undefined : seq[firstEmpty]);
      if (target === undefined) outputs.push(null);
      else {
        slots[target] = op.key;
        outputs.push(true);
      }
    }
  }
  return { slots, outputs };
}
