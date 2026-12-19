// Geometry of the linked-list figures: boxes on a row of slots that wraps
// into a snake (even rows run left to right, odd rows right to left, so the
// row turns sit one above the other), a lane above each row for arcs and a
// node that is not linked in yet, and a lane below for pointer tags.
// Pure: unit-tested without a DOM.

export interface Box {
  readonly x: number; // top-left corner
  readonly y: number;
  readonly w: number;
  readonly h: number;
}

export interface ListLayout {
  readonly nodeW: number;
  readonly nodeH: number;
  readonly perRow: number;
  readonly rows: number;
  /** Height of the space above a row's boxes (arcs, lifted node, role marker). */
  readonly above: number;
  /** Extra room at the outer ends of the rows for the U-turn arrows. */
  readonly turn: number;
  readonly height: number; // from `top` to the bottom of the last tag lane
  slot(s: number): Box & { readonly row: number; readonly col: number };
  /** Box of a node drawn above the row, between slot s - 1 and slot s. */
  lifted(s: number): Box;
}

export interface ListLayoutOptions {
  readonly width: number; // inner width available to the row
  readonly left: number; // x of the inner area
  readonly top: number; // y where the first row's lanes start
  readonly slots: number;
  /** Reserve room above each row for a lifted node (list.ops). */
  readonly lift: boolean;
  readonly thumb: boolean;
}

const MARKER = 14; // the role marker triangle above a box
const TAGS = 42; // pointer tags under a box

export function listLayout(o: ListLayoutOptions): ListLayout {
  const n = Math.max(1, o.slots);
  const nodeH = o.thumb ? 26 : 40;
  const arcLane = o.lift ? nodeH + (o.thumb ? 6 : 20) : o.thumb ? 10 : 30;
  const above = arcLane + (o.thumb ? 8 : MARKER);
  const below = o.thumb ? 4 : TAGS;
  const sizes = o.thumb
    ? [
        [28, 12],
        [22, 8],
      ]
    : [
        [44, 26],
        [36, 20],
      ];
  let nodeW = sizes[0]![0]!;
  let gap = sizes[0]![1]!;
  let turn = 0;
  let perRow = Math.max(1, Math.floor((o.width + gap) / (nodeW + gap)));
  if (perRow < n) {
    [nodeW, gap] = sizes[1] as [number, number];
    turn = o.thumb ? 8 : 18;
    perRow = Math.max(1, Math.floor((o.width - 2 * turn + gap) / (nodeW + gap)));
  }
  perRow = Math.min(perRow, n);
  const rows = Math.ceil(n / perRow);
  perRow = Math.ceil(n / rows); // balanced rows
  const rowW = perRow * nodeW + (perRow - 1) * gap;
  const offset = o.left + Math.max(0, (o.width - rowW) / 2);
  const rowH = above + nodeH + below;

  const slot = (s: number) => {
    const row = Math.floor(s / perRow);
    const k = s % perRow;
    const col = row % 2 === 0 ? k : perRow - 1 - k;
    return { x: offset + col * (nodeW + gap), y: o.top + row * rowH + above, w: nodeW, h: nodeH, row, col };
  };
  const lifted = (s: number): Box => {
    const b = slot(Math.min(s, n - 1));
    const a = s > 0 ? slot(s - 1) : null;
    const x = a && a.row === b.row ? (a.x + b.x) / 2 : b.x;
    return { x, y: b.y - above + 2, w: nodeW, h: nodeH };
  };
  return { nodeW, nodeH, perRow, rows, above, turn, height: rows * rowH, slot, lifted };
}

/** Point where the line from the centre of `b` towards `p` leaves the box. */
export function edgePoint(b: Box, p: { x: number; y: number }): { x: number; y: number } {
  const cx = b.x + b.w / 2;
  const cy = b.y + b.h / 2;
  const dx = p.x - cx;
  const dy = p.y - cy;
  if (dx === 0 && dy === 0) return { x: cx, y: cy };
  const t = Math.min(dx === 0 ? Infinity : b.w / 2 / Math.abs(dx), dy === 0 ? Infinity : b.h / 2 / Math.abs(dy));
  return { x: cx + dx * t, y: cy + dy * t };
}

export interface Route {
  readonly from: { x: number; y: number };
  readonly to: { x: number; y: number };
  readonly bend: number;
}

/**
 * How the arrow from box a (slot sa) to box b (slot sb) runs: straight between
 * neighbours, an arc over the row when it skips boxes, a U-turn outside the
 * row ends between rows, and a curve for anything else (a lifted node, a loop).
 */
export function route(
  L: ListLayout,
  a: Box & { row?: number; col?: number },
  b: Box & { row?: number; col?: number },
  lifted: boolean,
): Route {
  const mid = (x: Box) => ({ x: x.x + x.w / 2, y: x.y + x.h / 2 });
  if (!lifted && a.row !== undefined && b.row !== undefined && a.col !== undefined && b.col !== undefined) {
    if (a.row === b.row) {
      const dir = Math.sign(b.col - a.col) || 1;
      const span = Math.abs(b.col - a.col);
      if (span === 1) {
        return {
          from: { x: dir > 0 ? a.x + a.w : a.x, y: a.y + a.h / 2 },
          to: { x: dir > 0 ? b.x : b.x + b.w, y: b.y + b.h / 2 },
          bend: 0,
        };
      }
      const peak = Math.min(L.above - 6, 14 + 8 * span);
      return {
        from: { x: a.x + a.w / 2 + (dir * a.w) / 4, y: a.y },
        to: { x: b.x + b.w / 2 - (dir * b.w) / 4, y: b.y },
        bend: -dir * 2 * peak,
      };
    }
    if (Math.abs(a.row - b.row) === 1 && a.col === b.col) {
      // A U-turn at the end of a row: out of the row's outer side and back in.
      const out = a.col === 0 ? -1 : 1;
      const down = Math.sign(b.y - a.y) || 1;
      const x = out > 0 ? a.x + a.w : a.x;
      return { from: { x, y: a.y + a.h / 2 }, to: { x: out > 0 ? b.x + b.w : b.x, y: b.y + b.h / 2 }, bend: -out * down * 2 * Math.max(8, L.turn - 2) };
    }
  }
  const from = edgePoint(a, mid(b));
  const to = edgePoint(b, mid(a));
  const far = !lifted;
  return { from, to, bend: far ? 36 : 0 };
}
