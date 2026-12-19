// Pointer bookkeeping shared by the linked-list generators: real `next`
// pointers between element ids, plus the order the figure lays the boxes out
// in. `picture()` turns both into the serializable ListPicture of a frame.
import type { ElementId } from "../../contracts";

import type { ListPicture, PicNode } from "./types";

export interface ListBoard {
  /** Value of every node; the sentinel and null markers are absent. */
  readonly values: Map<ElementId, number>;
  /** next pointers; a missing entry = no arrow (a fresh node, or a null marker). */
  readonly next: Map<ElementId, ElementId>;
  /** Layout order of the boxes on the row. */
  row: ElementId[];
  /** A node drawn above the row before `row[liftedSlot]`, not linked in yet. */
  lifted: { readonly id: ElementId; readonly slot: number } | null;
}

export function kindOf(id: ElementId): PicNode["kind"] {
  return id === "s" ? "sentinel" : id.startsWith("nil") ? "null" : "node";
}

export function picture(b: ListBoard, pointers: Readonly<Record<string, ElementId | null>> = {}): ListPicture {
  const node = (id: ElementId, slot: number, lifted: boolean): PicNode => {
    const kind = kindOf(id);
    const base = { id, kind, value: kind === "node" ? (b.values.get(id) ?? null) : null, next: b.next.get(id) ?? null, slot };
    return lifted ? { ...base, lifted: true } : base;
  };
  const nodes = b.row.map((id, slot) => node(id, slot, false));
  if (b.lifted) nodes.push(node(b.lifted.id, b.lifted.slot, true));
  return { nodes, slots: b.row.length, pointers };
}

/** Ids drawn by a picture: every box, plus one arrow per box with a next pointer. */
export function pictureIds(p: ListPicture): ElementId[] {
  return [...p.nodes.map((n) => n.id), ...p.nodes.filter((n) => n.next !== null).map((n) => `${n.id}.next`)];
}

/** Values met when following next from `from` (exclusive), stopping at a null marker or after `limit` steps. */
export function follow(p: ListPicture, from: ElementId, limit = 64): number[] {
  const byId = new Map(p.nodes.map((n) => [n.id, n]));
  const out: number[] = [];
  let cur = byId.get(from)?.next ?? null;
  while (cur !== null && out.length < limit) {
    const n = byId.get(cur);
    if (!n || n.kind !== "node" || n.value === null) break;
    out.push(n.value);
    cur = n.next;
  }
  return out;
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "a", "a and b", "a, b and c". */
export function listing(xs: readonly (number | string)[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

/** True when `text` names `label` as a whole number or a whole phrase (the rule the prompt checks use). */
export function mentions(text: string, label: string): boolean {
  const esc = label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const re = /^-?\d+$/.test(label)
    ? new RegExp(`(?<![\\d.])${esc}(?![\\d.])`)
    : new RegExp(`(?<![A-Za-z0-9])${esc}(?![A-Za-z0-9])`, "i");
  return re.test(text);
}
