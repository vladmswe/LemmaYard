// Generator of "hash.chain" and "hash.resize": a hash set of small
// non-negative integers with separate chaining. Key k lives in bucket
// k mod m; m starts at 8 and doubles when an add would push the load factor
// size / m above 0.75, after which every key is rehashed bucket by bucket.
import type { Counters, ElementId, PredictChoice, Role, Trace } from "../../contracts";

import { attachPrompts, listText, plural, recorder, type Candidate } from "./frames";
import { chainHeader } from "./headers";
import {
  CHAIN_MAX_LOAD,
  CHAIN_START_CAPACITY,
  bucketId,
  formatLoad,
  hashOpLabel,
  type ChainKey,
  type ChainState,
  type HashOpsInput,
  type HashOutput,
} from "./types";

export interface ChainResult {
  /** Keys in the set after the last op, ascending. */
  readonly keys: number[];
  readonly capacity: number;
  /** Chains after the last op, bucket by bucket, oldest key first. */
  readonly buckets: number[][];
  /** One entry per op: add -> added, find -> found, remove -> removed. */
  readonly outputs: HashOutput[];
}

const numberChoices = (values: readonly number[]): PredictChoice[] =>
  [...new Set(values)].sort((a, b) => a - b).map((v) => ({ id: `b${v}`, label: String(v) }));

export function generateChain(input: HashOpsInput, vizId = "hash.chain"): Trace<ChainState, ChainResult> {
  let capacity = CHAIN_START_CAPACITY;
  let buckets: ChainKey[][] = Array.from({ length: capacity }, () => []);
  let size = 0;
  let serial = 0;
  let pending: ElementId[] = [];
  let oldCapacity: number | null = null;
  let removed: ChainState["removed"] = null;
  let op: string | null = null;
  let bucket: number | null = null;
  let out: string | null = null;
  let completed = 0;
  let hashes = 0;
  let comparisons = 0;
  let resizes = 0;
  let moves = 0;
  const outputs: HashOutput[] = [];
  const candidates: Candidate[] = [];

  const snap = (): ChainState => ({
    capacity,
    buckets: buckets.map((c) => c.slice()),
    size,
    pending: pending.slice(),
    oldCapacity,
    removed,
    op,
    bucket,
    out,
    completed,
  });
  const counters = (): Counters => ({ hashes, comparisons, resizes, moves });
  const { drafts, push } = recorder(snap, counters);
  let grows = 0;

  push({
    roles: {},
    line: null,
    phase: "Start",
    narration: `We run ${plural(input.ops.length, "op")} on a hash set with ${capacity} buckets. Key k goes to bucket k mod ${capacity}; keys that share a bucket form a chain.`,
    key: true,
  });

  /** Hash frame; returns the chain to scan. */
  const hashFrame = (key: number, again: boolean): ChainKey[] => {
    const b = key % capacity;
    bucket = b;
    hashes++;
    const chain = buckets[b] as ChainKey[];
    push({
      roles: { [bucketId(b)]: "current" },
      line: "chain.hash",
      phase: again ? "Hash again" : "Hash the key",
      narration: again
        ? `Hash ${key} again for ${capacity} buckets: ${key} mod ${capacity} = ${b}.`
        : `${op}: ${key} mod ${capacity} = ${b}, so ${key} belongs in bucket ${b}. ${
            chain.length ? `It holds ${plural(chain.length, "key")}: check ${chain.length === 1 ? "it" : "them"} first.` : "It is empty."
          }`,
      quiet: "Hash the key: its remainder modulo the number of buckets picks the bucket to look in.",
    });
    return chain;
  };

  /** Compares `key` along the chain; returns the position of the match or -1. Emits one frame per mismatch. */
  const scan = (key: number, chain: readonly ChainKey[], b: number): number => {
    for (let j = 0; j < chain.length; j++) {
      const it = chain[j] as ChainKey;
      comparisons++;
      if (it.key === key) return j;
      push({
        roles: { [bucketId(b)]: "current", [it.id]: "compared" },
        line: "chain.compare",
        phase: "Walk the chain",
        narration: `Compare ${key} with ${it.key}: not equal.${j + 1 < chain.length ? " Move to the next key in the chain." : ""}`,
        quiet: "Compare the key with the next one in the chain: not equal.",
      });
    }
    return -1;
  };

  const grow = () => {
    const old = capacity;
    const oldBuckets = buckets;
    oldCapacity = old;
    capacity = old * 2;
    resizes++;
    grows++;
    buckets = Array.from({ length: capacity }, (_, b) => (b < old ? (oldBuckets[b] as ChainKey[]).slice() : []));
    pending = oldBuckets.flatMap((c) => c.map((it) => it.id));
    bucket = null;
    const roles: Record<ElementId, Role> = {};
    for (let b = old; b < capacity; b++) roles[bucketId(b)] = "new";
    push({
      roles,
      line: "chain.grow",
      phase: "Too full: grow",
      narration: `A ${size + 1}th key in ${old} buckets would make the load factor ${formatLoad(size + 1, old)}, above ${CHAIN_MAX_LOAD}. Double to ${capacity} buckets first; every key must be rehashed.`,
      quiet: `One more key would push the load factor above ${CHAIN_MAX_LOAD}, so the table doubles its buckets and rehashes every key.`,
      ...(grows === 1 ? { key: true } : {}),
    });
    for (let j = 0; j < old; j++) {
      const chain = oldBuckets[j] as ChainKey[];
      if (chain.length === 0) continue;
      const stay: ChainKey[] = [];
      const go: ChainKey[] = [];
      const roles: Record<ElementId, Role> = {};
      const parts: string[] = [];
      for (const it of chain) {
        hashes++;
        moves++;
        const nb = it.key % capacity;
        (nb === j ? stay : go).push(it);
        roles[it.id] = "changed";
        parts.push(`${it.key} mod ${capacity} = ${nb}`);
      }
      buckets[j] = stay;
      buckets[j + old] = go;
      pending = pending.filter((id) => !chain.some((it) => it.id === id));
      const mover = go[0];
      if (mover) {
        const choices = numberChoices([j, j + old]);
        candidates.push({
          frame: drafts.length,
          prompt: {
            id: "chain-rehash",
            question: `Bucket ${j} is rehashed next. With ${capacity} buckets, which bucket does ${mover.key} go to?`,
            choices,
            answerId: `b${j + old}`,
            explain: `${mover.key} mod ${capacity} = ${j + old}. A key of old bucket ${j} either stays in ${j} or moves to ${j} + ${old} = ${j + old}, depending on one more bit of the key.`,
          },
        });
      }
      push({
        roles,
        line: "chain.rehash",
        phase: "Rehash",
        narration: `Rehash old bucket ${j}: ${parts.join(", ")}.${go.length ? ` ${go.length === 1 ? "That key moves" : "Those keys move"} to bucket ${j + old}.` : " Nothing moves."}`,
        quiet: "Rehash this bucket: each key goes to its remainder modulo the new number of buckets, the same index or that index plus the old count.",
      });
    }
    pending = [];
    oldCapacity = null;
  };

  input.ops.forEach((o) => {
    removed = null;
    out = null;
    op = hashOpLabel(o);
    const key = o.key;
    const start = drafts.length;
    let chain = hashFrame(key, false);
    const b = bucket as number;

    const willGrow = !chain.some((it) => it.key === key) && (size + 1) / capacity > CHAIN_MAX_LOAD;
    if (o.kind === "add" && chain.length > 0 && !willGrow) {
      const answer = b;
      const choices = numberChoices([answer, key % 10, Math.floor(key / capacity), (answer + 1) % capacity].filter((v, i, a) => a.indexOf(v) === i).slice(0, 3));
      if (choices.length >= 2) {
        candidates.push({
          frame: start,
          prompt: {
            id: "chain-bucket",
            question: `${op} runs next, with ${capacity} buckets. Which bucket does ${key} go to?`,
            choices,
            answerId: `b${answer}`,
            explain: `${key} = ${Math.floor(key / capacity)} × ${capacity} + ${answer}, so ${key} mod ${capacity} = ${answer}. That bucket already holds a key: a collision, so ${key} joins its chain.`,
          },
        });
      }
    }

    const pos = scan(key, chain, b);
    if (o.kind === "add") {
      if (pos >= 0) {
        const it = chain[pos] as ChainKey;
        out = "already there";
        completed++;
        outputs.push(false);
        push({
          roles: { [bucketId(b)]: "current", [it.id]: "done" },
          line: "chain.exists",
          phase: "Already there",
          narration: `Compare ${key} with ${it.key}: equal. ${key} is already in the set, so add changes nothing and returns false.`,
          quiet: "The key is already in the chain, so add changes nothing and returns false.",
        });
        return;
      }
      if ((size + 1) / capacity > CHAIN_MAX_LOAD) {
        grow();
        chain = hashFrame(key, true);
      }
      const nb = bucket as number;
      const item: ChainKey = { id: `k${serial++}`, key };
      chain.push(item);
      size++;
      out = "added";
      completed++;
      outputs.push(true);
      push({
        roles: { [item.id]: "new" },
        line: "chain.append",
        phase: "Append",
        narration: `${key} is not there yet: append it to bucket ${nb}'s chain. ${plural(size, "key")} in ${capacity} buckets: load factor ${formatLoad(size, capacity)}.`,
        quiet: "The key is not in its chain yet, so append it at the end of the chain.",
      });
      return;
    }

    if (o.kind === "find") {
      if (pos >= 0) {
        const it = chain[pos] as ChainKey;
        out = "found";
        completed++;
        outputs.push(true);
        push({
          roles: { [bucketId(b)]: "current", [it.id]: "done" },
          line: "chain.hit",
          phase: "Found",
          narration: `Compare ${key} with ${it.key}: equal. find returns true after ${plural(pos + 1, "comparison")}.`,
          quiet: "The key is in the chain: find returns true.",
        });
        return;
      }
      out = "not found";
      completed++;
      outputs.push(false);
      push({
        roles: { [bucketId(b)]: "visited" },
        line: "chain.miss",
        phase: "Not found",
        narration: chain.length
          ? `Bucket ${b} has no ${key} after ${plural(chain.length, "comparison")}: find returns false. No other bucket can hold ${key}.`
          : `Bucket ${b} is empty, so find returns false without a single comparison.`,
        quiet: "The chain ends without the key: find returns false. No other bucket can hold it.",
      });
      return;
    }

    // remove
    if (pos >= 0) {
      const it = chain[pos] as ChainKey;
      chain.splice(pos, 1);
      size--;
      removed = { item: it, bucket: b, pos };
      out = "removed";
      completed++;
      outputs.push(true);
      push({
        roles: { [it.id]: "removed" },
        line: "chain.unlink",
        phase: "Unlink",
        narration: `Compare ${key} with ${it.key}: equal. Unlink it from bucket ${b}'s chain; the keys after it close the gap. ${plural(size, "key")} left.`,
        quiet: "The key is in the chain: unlink it, and the keys after it close the gap.",
      });
      return;
    }
    out = "not found";
    completed++;
    outputs.push(false);
    push({
      roles: { [bucketId(b)]: "visited" },
      line: "chain.miss",
      phase: "Not found",
      narration: chain.length
        ? `Bucket ${b} has no ${key} after ${plural(chain.length, "comparison")}: remove returns false and changes nothing.`
        : `Bucket ${b} is empty: remove returns false and changes nothing.`,
      quiet: "The chain ends without the key: remove returns false and changes nothing.",
    });
  });

  removed = null;
  op = null;
  bucket = null;
  out = null;
  const keys = buckets.flatMap((c) => c.map((it) => it.key)).sort((a, b) => a - b);
  push({
    roles: {},
    line: null,
    phase: "Done",
    narration: `Done after ${plural(input.ops.length, "op")}. ${
      keys.length ? `The set holds ${listText(keys)} in ${capacity} buckets, load factor ${formatLoad(size, capacity)}.` : `The set is empty; it has ${capacity} buckets.`
    }`,
    key: true,
  });

  const frames = attachPrompts(drafts, candidates, (s) => chainHeader(s), 2);
  return {
    vizId,
    frames,
    result: { keys, capacity, buckets: buckets.map((c) => c.map((it) => it.key)), outputs },
  };
}
