// Geometry of the separate-chaining figure, without a DOM. Wide enough: the
// buckets form a row and each chain hangs below its bucket ("row"). Narrow
// (phones, 16 buckets): the buckets form a column and each chain runs to the
// right, wrapping onto extra lines when it does not fit ("column").
import type { ElementId } from "@/lib/guide/contracts";
import type { ChainKey, ChainState } from "@/lib/guide/traces/hash/types";

export interface Box {
  readonly x: number;
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface Point {
  readonly x: number;
  readonly y: number;
}

export interface ChainItemBox extends Box {
  readonly item: ChainKey;
  readonly ghost: boolean; // the key a remove just unlinked
}

export interface ChainLink {
  readonly key: string;
  readonly from: Point;
  readonly to: Point;
  readonly ghost: boolean; // touches the unlinked key
}

export interface ChainGeometry {
  readonly orientation: "row" | "column";
  readonly buckets: readonly Box[];
  readonly items: readonly ChainItemBox[];
  readonly links: readonly ChainLink[];
  readonly height: number;
}

export const CHAIN_PAD = 12;
export const CHAIN_HEADER = 40;
const MARKER = 16; // room above a row for the "current" marker
const GAP = 6; // between buckets in a row
const LINK = 16; // arrow length between boxes
const ROW_BUCKET_H = 24;
const LINE_GAP = 14; // between wrapped lines of one chain
const ROW_GAP = 12; // between bucket rows (room for the marker)

/** Chains as drawn: the unlinked key, if any, stays at its old place. */
export function displayChains(s: ChainState): { item: ChainKey; ghost: boolean }[][] {
  return s.buckets.map((c, b) => {
    const list = c.map((item) => ({ item, ghost: false }));
    if (s.removed && s.removed.bucket === b) list.splice(s.removed.pos, 0, { item: s.removed.item, ghost: true });
    return list;
  });
}

const mid = (b: Box, side: "top" | "bottom" | "left" | "right"): Point =>
  side === "top"
    ? { x: b.x + b.w / 2, y: b.y }
    : side === "bottom"
      ? { x: b.x + b.w / 2, y: b.y + b.h }
      : side === "left"
        ? { x: b.x, y: b.y + b.h / 2 }
        : { x: b.x + b.w, y: b.y + b.h / 2 };

export function chainGeometry(s: ChainState, width: number, thumb: boolean): ChainGeometry {
  const chains = displayChains(s);
  const m = s.capacity;
  const left = CHAIN_PAD + (thumb ? 4 : 0);
  const inner = Math.max(40, width - 2 * CHAIN_PAD - (thumb ? 8 : 0)); // thumbnails: room for the "new" badge
  const top = CHAIN_PAD + (thumb ? 0 : CHAIN_HEADER) + MARKER;
  const fitRow = Math.min(44, Math.floor((inner - (m - 1) * GAP) / m));
  const buckets: Box[] = [];
  const items: ChainItemBox[] = [];
  const links: ChainLink[] = [];
  const link = (from: Point, to: Point, a: ElementId, b: ElementId, ghost: boolean) =>
    links.push({ key: `${a}-${b}`, from, to, ghost });

  if (fitRow >= (thumb ? 28 : 32)) {
    const k = fitRow;
    const used = m * k + (m - 1) * GAP;
    const x0 = left + Math.max(0, (inner - used) / 2);
    let bottom = top + ROW_BUCKET_H;
    chains.forEach((chain, b) => {
      const box: Box = { x: x0 + b * (k + GAP), y: top, w: k, h: ROW_BUCKET_H };
      buckets.push(box);
      let prev: Box = box;
      let prevId = `b${b}`;
      let prevGhost = false;
      chain.forEach(({ item, ghost }, j) => {
        const it: ChainItemBox = { x: box.x, y: top + ROW_BUCKET_H + LINK + j * (k + LINK), w: k, h: k, item, ghost };
        items.push(it);
        link(mid(prev, "bottom"), mid(it, "top"), prevId, item.id, ghost || prevGhost);
        prev = it;
        prevId = item.id;
        prevGhost = ghost;
        bottom = Math.max(bottom, it.y + k);
      });
    });
    return { orientation: "row", buckets, items, links, height: bottom + CHAIN_PAD + 4 };
  }

  const bw = thumb ? 24 : 30;
  const k = thumb ? 26 : width >= 560 ? 36 : 30;
  const perLine = Math.max(1, Math.floor((inner - bw) / (k + LINK)));
  let y = top;
  chains.forEach((chain, b) => {
    const lines = Math.max(1, Math.ceil(chain.length / perLine));
    const box: Box = { x: left, y, w: bw, h: k };
    buckets.push(box);
    let prev: ChainItemBox | null = null;
    let prevBox: Box = box;
    let prevId = `b${b}`;
    chain.forEach(({ item, ghost }, j) => {
      const line = Math.floor(j / perLine);
      const col = j % perLine;
      const it: ChainItemBox = { x: left + bw + LINK + col * (k + LINK), y: y + line * (k + LINE_GAP), w: k, h: k, item, ghost };
      items.push(it);
      const wraps = j > 0 && col === 0;
      link(
        wraps ? mid(prevBox, "bottom") : mid(prevBox, "right"),
        wraps ? mid(it, "top") : mid(it, "left"),
        prevId,
        item.id,
        ghost || (prev?.ghost ?? false),
      );
      prev = it;
      prevBox = it;
      prevId = item.id;
    });
    y += lines * k + (lines - 1) * LINE_GAP + ROW_GAP;
  });
  return { orientation: "column", buckets, items, links, height: y - ROW_GAP + CHAIN_PAD + 4 };
}
