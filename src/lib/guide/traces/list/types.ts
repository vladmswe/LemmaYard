import type { ElementId } from "../../contracts";

// ------------------------------------------------------------ the shared picture

/**
 * What a linked-list figure draws: boxes placed on numbered slots of a row
 * (the renderer wraps the row into a snake), and one arrow per `next`.
 * The same picture serves list.ops, list.reverse and list.fastslow.
 */
export interface PicNode {
  /** "s" = sentinel, "n<k>" = the k-th node created, "nil…" = a null marker. */
  readonly id: ElementId;
  readonly kind: "node" | "sentinel" | "null";
  readonly value: number | null; // null for the sentinel and null markers
  /** Where `next` points: another element of the picture, or null = no arrow (a fresh node). */
  readonly next: ElementId | null;
  /** Position along the row, 0-based. */
  readonly slot: number;
  /** Drawn above the row between slot - 1 and slot: a new node that is not linked in yet. */
  readonly lifted?: boolean;
}

export interface ListPicture {
  readonly nodes: readonly PicNode[];
  /** Number of slots of the row (positions 0..slots-1). */
  readonly slots: number;
  /** The frame's named pointers (prev, curr, slow, ...), copied for the table view and the text alternative. */
  readonly pointers: Readonly<Record<string, ElementId | null>>;
}

/** Element id of the arrow that leaves `id` (its next pointer). */
export const linkId = (id: ElementId): ElementId => `${id}.next`;

export const LIST_MIN = -99;
export const LIST_MAX = 999;

// ------------------------------------------------------------ list.ops

export type ListOp =
  | { readonly kind: "insert"; readonly index: number; readonly value: number }
  | { readonly kind: "delete"; readonly value: number }
  | { readonly kind: "find"; readonly value: number };

export interface ListOpsInput {
  /** The list before the first op, head first. */
  readonly start: readonly number[];
  readonly ops: readonly ListOp[];
}

export interface ListOpsState {
  readonly pic: ListPicture;
  /** Values reachable from the sentinel, head first (the list as the code sees it). */
  readonly values: readonly number[];
  /** Op in progress or just finished, e.g. "insert 2 5"; null on the first and last frame. */
  readonly op: string | null;
  /** What the last op returned: "5 at index 2", "not found", "error", ... null if none yet. */
  readonly out: string | null;
  readonly completed: number;
}

export const LIST_OPS_MAX_START = 8;
export const LIST_OPS_MAX_OPS = 8;
export const SENTINEL_ID: ElementId = "s";
export const NULL_ID: ElementId = "nil";

export const LIST_OPS_LINES = [
  "list.insert.walk",
  "list.insert.range",
  "list.insert.new",
  "list.insert.link",
  "list.insert.attach",
  "list.delete.compare",
  "list.delete.unlink",
  "list.delete.missing",
  "list.find.compare",
  "list.find.missing",
] as const;

export function listOpLabel(op: ListOp): string {
  return op.kind === "insert" ? `insert ${op.index} ${op.value}` : `${op.kind} ${op.value}`;
}

// ------------------------------------------------------------ list.reverse

export interface ReverseInput {
  readonly values: readonly number[];
}

export interface ReverseState {
  readonly pic: ListPicture;
  /** Nodes whose next already points backwards. */
  readonly flipped: number;
  readonly total: number;
  readonly done: boolean;
}

export const REVERSE_MAX_VALUES = 8;
/** The null that prev starts at (left of the list) and the one the old tail points to. */
export const NULL_LEFT_ID: ElementId = "nilL";
export const NULL_RIGHT_ID: ElementId = "nilR";

export const REVERSE_LINES = ["reverse.save", "reverse.flip", "reverse.advance", "reverse.done"] as const;

// ------------------------------------------------------------ list.fastslow

export interface FastSlowInput {
  readonly values: readonly number[];
  /** The last node's next points back at this index; null = it points to null (no cycle). */
  readonly loopTo: number | null;
}

export interface FastSlowState {
  readonly pic: ListPicture;
  readonly rounds: number;
  /** null while running; then "cycle" (they met) or "end" (fast ran off the list). */
  readonly verdict: "cycle" | "end" | null;
}

export const FASTSLOW_MAX_VALUES = 10;

export const FASTSLOW_LINES = ["fastslow.check", "fastslow.slow", "fastslow.fast", "fastslow.meet", "fastslow.end"] as const;

export const nodeId = (k: number): ElementId => `n${k}`;
