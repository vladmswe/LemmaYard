import type { ElementId } from "../../contracts";

// ------------------------------------------------------------ shared input

export type HashOpKind = "add" | "find" | "remove";

export interface HashOp {
  readonly kind: HashOpKind;
  readonly key: number;
}

export interface HashOpsInput {
  readonly ops: readonly HashOp[];
}

export const HASH_MAX_OPS = 12;
export const HASH_MIN_KEY = 0;
export const HASH_MAX_KEY = 99;

export function hashOpLabel(op: HashOp): string {
  return `${op.kind} ${op.key}`;
}

/** Load factor with two decimals, e.g. 0.75, 0.44, 0.00. */
export function formatLoad(size: number, capacity: number): string {
  return (size / capacity).toFixed(2);
}

/** Result per op: true = added / found / removed; false = already there / not found; null = failed (table full). */
export type HashOutput = boolean | null;

// ------------------------------------------------------------ hash.chain / hash.resize

export interface ChainKey {
  readonly id: ElementId; // "k<serial>", one per successful add (never reused)
  readonly key: number;
}

export interface ChainState {
  readonly capacity: number;
  /** One chain per bucket, oldest key first. During a rehash, keys not moved yet sit in their old bucket. */
  readonly buckets: readonly (readonly ChainKey[])[];
  readonly size: number;
  /** Ids of keys a rehash in progress has not moved yet (drawn muted). */
  readonly pending: readonly ElementId[];
  /** Bucket count before the rehash in progress; null when no rehash is running. */
  readonly oldCapacity: number | null;
  /** The key a remove just unlinked, drawn faded at its old place in the chain. */
  readonly removed: { readonly item: ChainKey; readonly bucket: number; readonly pos: number } | null;
  /** Op in progress or just finished, e.g. "add 20"; null on the first and last frame. */
  readonly op: string | null;
  /** Bucket the op works on (its hash), or null. */
  readonly bucket: number | null;
  /** Outcome of the op so far, e.g. "added", "not found"; null while it runs. */
  readonly out: string | null;
  readonly completed: number;
}

export const CHAIN_START_CAPACITY = 8;
/** An add that would make size / capacity larger than this grows the table first. */
export const CHAIN_MAX_LOAD = 0.75;

export const CHAIN_LINES = [
  "chain.hash",
  "chain.compare",
  "chain.exists",
  "chain.grow",
  "chain.rehash",
  "chain.append",
  "chain.hit",
  "chain.miss",
  "chain.unlink",
] as const;

export const bucketId = (b: number): ElementId => `b${b}`;

// ------------------------------------------------------------ hash.probe

/** A slot of the probing table: a key, a tombstone or empty. */
export type ProbeSlot = number | "deleted" | null;

export interface ProbeState {
  readonly slots: readonly ProbeSlot[];
  readonly size: number;
  readonly tombstones: number;
  /** Op in progress or just finished; null on the first and last frame. */
  readonly op: string | null;
  /** Home slot of the op's key (key mod 8), or null. */
  readonly home: number | null;
  /** Slots this op has probed so far, in order (arcs join consecutive ones). */
  readonly path: readonly number[];
  readonly out: string | null;
  readonly completed: number;
}

export const PROBE_CAPACITY = 8;

export const PROBE_LINES = [
  "probe.hash",
  "probe.empty",
  "probe.tomb",
  "probe.compare",
  "probe.exists",
  "probe.full",
  "probe.place",
  "probe.hit",
  "probe.miss",
  "probe.unlink",
] as const;

export const slotId = (i: number): ElementId => `s${i}`;
