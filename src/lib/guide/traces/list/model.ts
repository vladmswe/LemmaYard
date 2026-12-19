// Visualizations of the linked-lists lesson. All three draw a ListPicture
// (boxes on a row, one arrow per next pointer).
//
// "list.ops": insert / delete / find on a list with a sentinel node.
// Snippet `linked-lists/linked_list` (Python / JavaScript):
//   list.insert.walk     prev = prev.next  (in insert)            prev = prev.next;
//   list.insert.range    if prev.next is None: raise IndexError   if (prev.next === null) throw ...
//   list.insert.new      node = Node(value)                       const node = new Node(value);
//   list.insert.link     node.next = prev.next                    node.next = prev.next;
//   list.insert.attach   prev.next = node                         prev.next = node;
//   list.delete.compare  if prev.next.value == value:             if (prev.next.value === value) {
//   list.delete.unlink   prev.next = prev.next.next               prev.next = prev.next.next;
//   list.delete.missing  return False                             return false;
//   list.find.compare    if node.value == value:                  if (node.value === value) return index;
//   list.find.missing    return -1                                return -1;
//
// "list.reverse": snippet `linked-lists/reverse`:
//   reverse.save     next_node = curr.next      reverse.flip  curr.next = prev
//   reverse.advance  prev = curr / curr = next_node (two lines)   reverse.done  return prev
//
// "list.fastslow": snippet `linked-lists/fast_slow`:
//   fastslow.check  while fast is not None and fast.next is not None:
//   fastslow.slow   slow = slow.next        fastslow.fast  fast = fast.next.next
//   fastslow.meet   if slow is fast: return True, ...       fastslow.end  return False, ...
import type { InputSpec, ParseResult, VizModel } from "../../contracts";
import { parseIntList, parseOpScript } from "../../input/parsers";

import { generateFastSlow } from "./fastslow";
import { generateListOps } from "./ops";
import { generateReverse } from "./reverse";
import { follow, pictureIds } from "./picture";
import {
  FASTSLOW_DEFAULT,
  FASTSLOW_PRESETS,
  LIST_OPS_DEFAULT,
  LIST_OPS_PRESETS,
  REVERSE_DEFAULT,
  REVERSE_PRESETS,
} from "./presets";
import {
  FASTSLOW_LINES,
  FASTSLOW_MAX_VALUES,
  LIST_MAX,
  LIST_MIN,
  LIST_OPS_LINES,
  LIST_OPS_MAX_OPS,
  LIST_OPS_MAX_START,
  REVERSE_LINES,
  REVERSE_MAX_VALUES,
  listOpLabel,
  type FastSlowInput,
  type FastSlowState,
  type ListOp,
  type ListOpsInput,
  type ListOpsState,
  type ListPicture,
  type ReverseInput,
  type ReverseState,
} from "./types";

export * from "./types";
export type { ListOpsResult } from "./ops";
export type { FastSlowResult } from "./fastslow";

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}

/** Rows of the "Show as table" view: one row per box, in row order, with its pointer and the named pointers on it. */
function pictureRows(pic: ListPicture): (string | number)[][] {
  const byId = new Map(pic.nodes.map((n) => [n.id, n]));
  const name = (id: string | null) => {
    if (id === null) return "";
    const n = byId.get(id);
    if (!n) return "";
    return n.kind === "sentinel" ? "sentinel" : n.kind === "null" ? "null" : String(n.value);
  };
  return pic.nodes
    .filter((n) => n.kind !== "null")
    .slice()
    .sort((a, b) => a.slot - b.slot || Number(!a.lifted) - Number(!b.lifted)) // a lifted node goes in before its slot
    .map((n): (string | number)[] => [
      n.kind === "sentinel" ? "sentinel" : String(n.value),
      n.next === null ? "nothing yet" : name(n.next),
      Object.entries(pic.pointers)
        .filter(([, id]) => id === n.id)
        .map(([p]) => p)
        .join(", "),
    ]);
}

/** " Pointers: prev at 9, curr at null." for the text alternative. */
function pointerText(pic: ListPicture): string {
  const byId = new Map(pic.nodes.map((n) => [n.id, n]));
  const parts = Object.entries(pic.pointers).map(([name, id]) => {
    const n = id === null ? undefined : byId.get(id);
    const at = !n || n.kind === "null" ? "null" : n.kind === "sentinel" ? "the sentinel" : String(n.value);
    return `${name} at ${at}`;
  });
  return parts.length ? ` Pointers: ${parts.join(", ")}.` : "";
}

// ------------------------------------------------------------ list.ops

export function formatListOps(v: ListOpsInput): string {
  return `${v.start.join(", ")} | ${v.ops.map(listOpLabel).join(", ")}`.trim();
}

export function parseListOps(raw: string): ParseResult<ListOpsInput> {
  const bar = raw.indexOf("|");
  if (bar === -1) return fail("Put the starting list, then |, then the ops, e.g. 3, 9 | insert 1 5, delete 3");
  const left = raw.slice(0, bar).trim();
  let start: number[] = [];
  if (left !== "") {
    const r = parseIntList(left, { min: LIST_MIN, max: LIST_MAX, maxCount: LIST_OPS_MAX_START });
    if (!r.ok) return fail(`Starting list: ${r.error}`);
    start = r.value;
  }
  const r = parseOpScript(raw.slice(bar + 1), { insert: ["int", "int"], delete: ["int"], find: ["int"] } as const, {
    min: LIST_MIN,
    max: LIST_MAX,
    maxOps: LIST_OPS_MAX_OPS,
  });
  if (!r.ok) return r;
  const ops: ListOp[] = [];
  for (const [k, c] of r.value.entries()) {
    if (c.op === "insert") {
      const index = c.args[0] as number;
      if (index < 0) return fail(`Op ${k + 1} 'insert': the index must be 0 or more`);
      ops.push({ kind: "insert", index, value: c.args[1] as number });
    } else {
      ops.push({ kind: c.op, value: c.args[0] as number });
    }
  }
  return { ok: true, value: { start, ops } };
}

const listOpsInput: InputSpec<ListOpsInput> = {
  label: "List | ops",
  placeholder: "3, 9, 7 | insert 2 5, delete 3, find 7",
  help: `Up to ${LIST_OPS_MAX_START} starting values, then |, then up to ${LIST_OPS_MAX_OPS} ops: insert <index> <value>, delete <value> or find <value>. Numbers from ${LIST_MIN} to ${LIST_MAX}.`,
  maxLength: 200,
  parse: parseListOps,
  format: formatListOps,
  presets: LIST_OPS_PRESETS,
};

function describeListOps(s: ListOpsState): string {
  const list = s.values.length ? `From the head: ${s.values.join(", ")}, then null.` : "The list is empty: the sentinel points at null.";
  const lifted = s.pic.nodes.find((n) => n.lifted);
  const extra = lifted ? ` A new node holding ${lifted.value} is not linked in yet.` : "";
  const out = s.out === null ? "" : ` Last result: ${s.out}.`;
  return `Singly linked list with a sentinel, ${s.values.length} nodes. ${list}${extra}${out}${pointerText(s.pic)}`;
}

export const listOpsModel: VizModel<ListOpsState, ListOpsInput> = {
  id: "list.ops",
  title: "Linked list insert, delete and find",
  generate: generateListOps,
  describe: describeListOps,
  ids: (s) => pictureIds(s.pic),
  defaultInput: LIST_OPS_DEFAULT,
  input: listOpsInput,
  lineIds: LIST_OPS_LINES,
  counters: ["nodesVisited", "comparisons", "pointerWrites", "allocations"],
};

export function listOpsTable(s: ListOpsState) {
  return {
    caption: `Linked list with a sentinel: ${s.values.length} nodes${s.op ? `, ${s.op}` : ""}`,
    columns: ["Node", "next points at", "Pointers"],
    rows: pictureRows(s.pic),
  };
}

// ------------------------------------------------------------ list.reverse

export function parseReverse(raw: string): ParseResult<ReverseInput> {
  const r = parseIntList(raw, { min: LIST_MIN, max: LIST_MAX, maxCount: REVERSE_MAX_VALUES });
  return r.ok ? { ok: true, value: { values: r.value } } : r;
}

const reverseInput: InputSpec<ReverseInput> = {
  label: "List values",
  placeholder: "4, 8, 15, 16, 23",
  help: `1 to ${REVERSE_MAX_VALUES} whole numbers from ${LIST_MIN} to ${LIST_MAX}, head first, comma separated.`,
  maxLength: 200,
  parse: parseReverse,
  format: (v) => v.values.join(", "),
  presets: REVERSE_PRESETS,
};

function describeReverse(s: ReverseState): string {
  const tail = s.pic.nodes.find((n) => n.kind === "node" && n.slot === s.total);
  const back = tail && s.done ? ` From the new head: ${[tail.value, ...follow(s.pic, tail.id)].join(", ")}, then null.` : "";
  return `Reversing a list of ${s.total} nodes: ${s.flipped} of ${s.total} next pointers turned around.${pointerText(s.pic)}${back}`;
}

export const listReverseModel: VizModel<ReverseState, ReverseInput> = {
  id: "list.reverse",
  title: "Reversing a linked list",
  generate: generateReverse,
  describe: describeReverse,
  ids: (s) => pictureIds(s.pic),
  defaultInput: REVERSE_DEFAULT,
  input: reverseInput,
  lineIds: REVERSE_LINES,
  counters: ["nodesVisited", "pointerWrites"],
};

export function reverseTable(s: ReverseState) {
  return {
    caption: `Reversal: ${s.flipped} of ${s.total} pointers turned`,
    columns: ["Node", "next points at", "Pointers"],
    rows: pictureRows(s.pic),
  };
}

// ------------------------------------------------------------ list.fastslow

export function formatFastSlow(v: FastSlowInput): string {
  return `${v.values.join(", ")}${v.loopTo === null ? "" : ` loop ${v.loopTo}`}`;
}

export function parseFastSlow(raw: string): ParseResult<FastSlowInput> {
  const m = /^([\s\S]*?)(?:\bloop\b([\s\S]*))?$/i.exec(raw.trim()) as RegExpExecArray;
  const r = parseIntList(m[1] ?? "", { min: LIST_MIN, max: LIST_MAX, maxCount: FASTSLOW_MAX_VALUES });
  if (!r.ok) return r;
  if (m[2] === undefined) return { ok: true, value: { values: r.value, loopTo: null } };
  const t = m[2].trim();
  if (!/^\d+$/.test(t)) return fail("After 'loop' put the index the last node points back to, e.g. loop 2");
  const loopTo = Number(t);
  if (loopTo >= r.value.length) return fail(`loop ${loopTo}: the list has indices 0 to ${r.value.length - 1}`);
  return { ok: true, value: { values: r.value, loopTo } };
}

const fastSlowInput: InputSpec<FastSlowInput> = {
  label: "List values",
  placeholder: "12, 7, 30, 5, 18, 9 loop 2",
  help: `1 to ${FASTSLOW_MAX_VALUES} whole numbers, head first. Add "loop k" to point the last node back at index k.`,
  maxLength: 200,
  parse: parseFastSlow,
  format: formatFastSlow,
  presets: FASTSLOW_PRESETS,
};

function describeFastSlow(s: FastSlowState): string {
  const nodes = s.pic.nodes.filter((n) => n.kind === "node").sort((a, b) => a.slot - b.slot);
  const last = nodes.at(-1);
  const target = last ? s.pic.nodes.find((n) => n.id === last.next) : undefined;
  const shape =
    target && target.kind === "node"
      ? `the last node points back at ${target.value} (index ${target.slot})`
      : "the last node points at null";
  const verdict = s.verdict === "cycle" ? " The pointers met: there is a cycle." : s.verdict === "end" ? " fast reached the end: no cycle." : "";
  return `List ${nodes.map((n) => n.value).join(", ")}; ${shape}. ${s.rounds} rounds so far.${pointerText(s.pic)}${verdict}`;
}

export const listFastSlowModel: VizModel<FastSlowState, FastSlowInput> = {
  id: "list.fastslow",
  title: "Fast and slow pointers",
  generate: generateFastSlow,
  describe: describeFastSlow,
  ids: (s) => pictureIds(s.pic),
  defaultInput: FASTSLOW_DEFAULT,
  input: fastSlowInput,
  lineIds: FASTSLOW_LINES,
  counters: ["nodesVisited", "comparisons"],
};

export function fastSlowTable(s: FastSlowState) {
  return {
    caption: `Fast and slow pointers after ${s.rounds} rounds`,
    columns: ["Node", "next points at", "Pointers"],
    rows: pictureRows(s.pic),
  };
}

