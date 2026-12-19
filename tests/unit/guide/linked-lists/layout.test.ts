// The snake layout of the list figures: rows wrap, odd rows run right to
// left so turns line up, and arrows between neighbours are straight.
import { describe, expect, it } from "vitest";

import { edgePoint, listLayout, route } from "@/components/guide/viz/list/list-layout";

describe("listLayout", () => {
  it("keeps a short list on one row at 1040 px", () => {
    const L = listLayout({ width: 1016, left: 12, top: 0, slots: 7, lift: false, thumb: false });
    expect(L.rows).toBe(1);
    expect([0, 1, 2, 3, 4, 5, 6].map((s) => L.slot(s).row)).toEqual([0, 0, 0, 0, 0, 0, 0]);
    expect(L.slot(1).x).toBeGreaterThan(L.slot(0).x);
  });

  it("wraps into a snake at 288 px (full rows, then the rest); each turn is one box above the next", () => {
    const L = listLayout({ width: 264, left: 12, top: 0, slots: 10, lift: true, thumb: false });
    expect(L.rows).toBeGreaterThan(1);
    const rows = Array.from({ length: 10 }, (_, s) => L.slot(s).row);
    const counts = rows.reduce<number[]>((a, r) => ((a[r] = (a[r] ?? 0) + 1), a), []);
    expect(counts.slice(0, -1).every((c) => c === L.perRow)).toBe(true);
    expect(counts.at(-1)).toBeGreaterThan(0);
    for (let s = 0; s + 1 < 10; s++) {
      const a = L.slot(s);
      const b = L.slot(s + 1);
      if (a.row !== b.row) expect(b.col).toBe(a.col);
      else expect(Math.abs(b.col - a.col)).toBe(1);
    }
    for (let s = 0; s < 10; s++) {
      const b = L.slot(s);
      expect(b.x).toBeGreaterThanOrEqual(12);
      expect(b.x + b.w).toBeLessThanOrEqual(12 + 264);
    }
  });

  it("places a lifted node between its neighbours, above the row", () => {
    const L = listLayout({ width: 1016, left: 12, top: 0, slots: 5, lift: true, thumb: false });
    const box = L.lifted(3);
    expect(box.x).toBeCloseTo((L.slot(2).x + L.slot(3).x) / 2);
    expect(box.y + box.h).toBeLessThan(L.slot(3).y);
  });
});

describe("routes", () => {
  const L = listLayout({ width: 1016, left: 12, top: 0, slots: 6, lift: false, thumb: false });
  it("neighbours are joined by a straight arrow between facing edges", () => {
    const r = route(L, L.slot(1), L.slot(2), false);
    expect(r.bend).toBe(0);
    expect(r.from.x).toBe(L.slot(1).x + L.nodeW);
    expect(r.to.x).toBe(L.slot(2).x);
  });
  it("an arrow that skips boxes arcs above the row, in either direction", () => {
    const fwd = route(L, L.slot(1), L.slot(3), false);
    const back = route(L, L.slot(5), L.slot(2), false);
    expect(fwd.bend).toBeLessThan(0); // left to right: negative bend = up
    expect(back.bend).toBeGreaterThan(0); // right to left: positive bend = up
    expect(fwd.from.y).toBe(L.slot(1).y);
  });
  it("edgePoint leaves the box on the side facing the target", () => {
    expect(edgePoint({ x: 0, y: 0, w: 40, h: 40 }, { x: 100, y: 20 })).toEqual({ x: 40, y: 20 });
    expect(edgePoint({ x: 0, y: 0, w: 40, h: 40 }, { x: 20, y: -50 })).toEqual({ x: 20, y: 0 });
  });
});
