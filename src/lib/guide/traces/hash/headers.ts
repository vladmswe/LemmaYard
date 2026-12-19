// Header lines of the hash figures. The renderers draw exactly these, and the
// generators check them so a prompt's answer is never shown above the figure.
import { formatLoad, type ChainState, type ProbeState } from "./types";

export function chainHeader(s: ChainState): [string, string] {
  const first = `${s.size} ${s.size === 1 ? "key" : "keys"} · ${s.capacity} buckets · load ${formatLoad(s.size, s.capacity)}`;
  let second: string;
  if (s.op === null) second = s.completed ? "All ops done" : "No op yet";
  else if (s.oldCapacity !== null) second = `${s.op} · rehashing into ${s.capacity}`;
  else second = `${s.op}${s.bucket !== null ? ` → bucket ${s.bucket}` : ""}${s.out ? ` · ${s.out}` : ""}`;
  return [first, second];
}

export function probeHeader(s: ProbeState): [string, string] {
  const first = `${s.size} ${s.size === 1 ? "key" : "keys"} · ${s.tombstones} ${s.tombstones === 1 ? "tombstone" : "tombstones"} · ${s.slots.length} slots`;
  let second: string;
  if (s.op === null) second = s.completed ? "All ops done" : "No op yet";
  else second = `${s.op}${s.home !== null ? ` · home ${s.home}` : ""}${s.out ? ` · ${s.out}` : ""}`;
  return [first, second];
}
