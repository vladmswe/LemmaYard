// Visualizations of the hash tables lesson:
//
// "hash.chain" and "hash.resize": a hash set with separate chaining (8 buckets,
// doubling when an add would push the load factor above 0.75). Both use the
// snippet `hash-tables/chained_set`; "hash.resize" only starts from a script
// whose seventh add grows the table. Line ids (Python / JavaScript):
//   chain.hash     bucket = self.buckets[key % len(self.buckets)]   (add, contains, remove; again after a grow)
//   chain.compare  if k == key:                                     (every chain walk)
//   chain.exists   return False   (add: key already there)
//   chain.grow     if (self._size + 1) / len(self.buckets) > 0.75:
//   chain.rehash   self.buckets[k % len(self.buckets)].append(k)    (in _grow)
//   chain.append   bucket.append(key)
//   chain.hit      return True    (contains)
//   chain.miss     return False   (contains, remove: not in the chain)
//   chain.unlink   bucket.pop(i)  (remove)
//
// "hash.probe": linear probing in 8 slots with tombstones. Snippet
// `hash-tables/probing_set`:
//   probe.hash     i = key % len(self.slots)
//   probe.empty    if slot is None:
//   probe.tomb     if slot is DELETED:      (add only; contains/remove skip it at probe.compare)
//   probe.compare  if slot == key:  / elif slot == key:
//   probe.exists   return False   (add)
//   probe.full     raise OverflowError(...)
//   probe.place    self.slots[...] = key
//   probe.hit      return True    (contains)
//   probe.miss     return False   (after probing every slot)
//   probe.unlink   self.slots[i] = DELETED
import type { InputSpec, ParseResult, VizModel } from "../../contracts";
import { parseOpScript } from "../../input/parsers";

import { generateChain } from "./chain";
import { generateProbe } from "./probe";
import { CHAIN_DEFAULT, CHAIN_PRESETS, PROBE_DEFAULT, PROBE_PRESETS, RESIZE_DEFAULT, RESIZE_PRESETS } from "./presets";
import {
  CHAIN_LINES,
  HASH_MAX_KEY,
  HASH_MAX_OPS,
  HASH_MIN_KEY,
  PROBE_LINES,
  bucketId,
  formatLoad,
  hashOpLabel,
  slotId,
  type ChainKey,
  type ChainState,
  type HashOp,
  type HashOpsInput,
  type ProbeSlot,
  type ProbeState,
} from "./types";

export * from "./types";
export { chainHeader, probeHeader } from "./headers";
export type { ChainResult } from "./chain";
export type { ProbeResult } from "./probe";

// ------------------------------------------------------------ input (shared)

export function formatHashOps(v: HashOpsInput): string {
  return v.ops.map(hashOpLabel).join(", ");
}

export function parseHashOps(raw: string): ParseResult<HashOpsInput> {
  const r = parseOpScript(raw, { add: ["int"], find: ["int"], remove: ["int"] } as const, {
    min: HASH_MIN_KEY,
    max: HASH_MAX_KEY,
    maxOps: HASH_MAX_OPS,
  });
  if (!r.ok) return r;
  return { ok: true, value: { ops: r.value.map((c): HashOp => ({ kind: c.op, key: c.args[0] as number })) } };
}

const inputSpec = (presets: InputSpec<HashOpsInput>["presets"], placeholder: string): InputSpec<HashOpsInput> => ({
  label: "Set ops",
  placeholder,
  help: `Up to ${HASH_MAX_OPS} ops, comma separated: add <key>, find <key> or remove <key>. Keys are whole numbers from ${HASH_MIN_KEY} to ${HASH_MAX_KEY}.`,
  maxLength: 200,
  parse: parseHashOps,
  format: formatHashOps,
  presets,
});

// ------------------------------------------------------------ hash.chain / hash.resize

function describeChain(s: ChainState): string {
  const chains = s.buckets
    .map((c, b) => (c.length ? `bucket ${b}: ${c.map((it) => it.key).join(", ")}` : null))
    .filter((x): x is string => x !== null);
  const body = chains.length ? `Non-empty buckets, chain order: ${chains.join("; ")}.` : "Every bucket is empty.";
  const rehash = s.oldCapacity !== null ? ` Rehashing from ${s.oldCapacity} buckets; ${s.pending.length} keys still to move.` : "";
  const removed = s.removed ? ` ${s.removed.item.key} was just removed from bucket ${s.removed.bucket}.` : "";
  return `Hash set with ${s.capacity} buckets and ${s.size} ${s.size === 1 ? "key" : "keys"}, load factor ${formatLoad(s.size, s.capacity)}. ${body}${rehash}${removed}`;
}

const chainIds = (s: ChainState) => [
  ...s.buckets.map((_, b) => bucketId(b)),
  ...s.buckets.flatMap((c) => c.map((it) => it.id)),
  ...(s.removed ? [s.removed.item.id] : []),
];

export const hashChainModel: VizModel<ChainState, HashOpsInput> = {
  id: "hash.chain",
  title: "Hash set with separate chaining",
  generate: (input) => generateChain(input, "hash.chain"),
  describe: describeChain,
  ids: chainIds,
  defaultInput: CHAIN_DEFAULT,
  input: inputSpec(CHAIN_PRESETS, "add 12, add 20, find 20"),
  lineIds: CHAIN_LINES,
  counters: ["hashes", "comparisons", "resizes", "moves"],
};

export const hashResizeModel: VizModel<ChainState, HashOpsInput> = {
  id: "hash.resize",
  title: "Hash table growth and rehash",
  generate: (input) => generateChain(input, "hash.resize"),
  describe: describeChain,
  ids: chainIds,
  defaultInput: RESIZE_DEFAULT,
  input: inputSpec(RESIZE_PRESETS, "add 1, add 2, add 3, add 4, add 5, add 6, add 7"),
  lineIds: CHAIN_LINES,
  counters: ["hashes", "resizes", "moves", "comparisons"],
};

export function chainTable(s: ChainState) {
  const pending = new Set(s.pending);
  return {
    caption: `Buckets: ${s.capacity}, keys: ${s.size}, load factor ${formatLoad(s.size, s.capacity)}`,
    columns: ["Bucket", "Chain", "Note"],
    rows: s.buckets.map((c, b): (string | number)[] => {
      const keys = c.map((it: ChainKey) => it.key);
      const notes: string[] = [];
      if (b === s.bucket) notes.push("this op's bucket");
      if (c.some((it) => pending.has(it.id))) notes.push("not rehashed yet");
      if (s.removed && s.removed.bucket === b) notes.push(`${s.removed.item.key} just removed`);
      return [b, keys.length ? keys.join(" → ") : "empty", notes.join("; ")];
    }),
  };
}

// ------------------------------------------------------------ hash.probe

const slotText = (s: ProbeSlot): string => (s === null ? "empty" : s === "deleted" ? "tombstone" : String(s));

function describeProbe(s: ProbeState): string {
  const path = s.path.length ? ` This op probed slots ${s.path.join(", ")}.` : "";
  return `Linear probing table of ${s.slots.length} slots, ${s.size} ${s.size === 1 ? "key" : "keys"} and ${s.tombstones} ${s.tombstones === 1 ? "tombstone" : "tombstones"}. Slots 0 to ${s.slots.length - 1}: ${s.slots
    .map(slotText)
    .join(", ")}.${path}`;
}

export const hashProbeModel: VizModel<ProbeState, HashOpsInput> = {
  id: "hash.probe",
  title: "Open addressing with linear probing",
  generate: generateProbe,
  describe: describeProbe,
  ids: (s) => s.slots.map((_, i) => slotId(i)),
  defaultInput: PROBE_DEFAULT,
  input: inputSpec(PROBE_PRESETS, "add 10, add 18, find 18"),
  lineIds: PROBE_LINES,
  counters: ["hashes", "probes"],
};

export function probeTable(s: ProbeState) {
  const probed = new Set(s.path);
  return {
    caption: `Slots: ${s.slots.length}, keys: ${s.size}, tombstones: ${s.tombstones}`,
    columns: ["Slot", "Content", "Note"],
    rows: s.slots.map((slot, i): (string | number)[] => [
      i,
      slotText(slot),
      [i === s.home ? "home slot" : "", probed.has(i) ? "probed" : ""].filter(Boolean).join(", "),
    ]),
  };
}
