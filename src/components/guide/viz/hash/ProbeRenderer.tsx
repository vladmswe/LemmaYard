"use client";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import { Arrow } from "@/components/guide/svg/Arrow";
import { PointerTag } from "@/components/guide/svg/PointerTag";
import { RoleShape } from "@/components/guide/svg/RoleShape";
import { VizSvg } from "@/components/guide/svg/VizSvg";
import { roleStyle } from "@/components/guide/svg/role-style";
import { probeHeader } from "@/lib/guide/traces/hash/headers";
import { slotId, type ProbeState } from "@/lib/guide/traces/hash/types";

const PAD = 12;
const HEADER = 40;
const ARC = 44; // room above the slots for the probe arcs and the marker
const GAP = 4;
const BELOW = 56; // index labels and the "home" tag

export interface ProbeGeometry {
  readonly cell: number;
  readonly x0: number;
  readonly top: number;
  readonly height: number;
}

export function probeGeometry(slots: number, width: number, thumb: boolean): ProbeGeometry {
  const inner = Math.max(40, width - 2 * PAD - (thumb ? 8 : 0));
  const cell = Math.max(24, Math.min(52, Math.floor((inner - (slots - 1) * GAP) / slots)));
  const used = slots * cell + (slots - 1) * GAP;
  const x0 = PAD + (thumb ? 4 : 0) + Math.max(0, (inner - used) / 2);
  const top = PAD + (thumb ? 0 : HEADER) + (thumb ? 24 : ARC);
  return { cell, x0, top, height: top + cell + (thumb ? 6 : BELOW) + PAD };
}

/**
 * The probing table as a row of slots: keys, tombstones ("del") and empty
 * slots (dashed). Arcs above the row join the slots this op has probed, in
 * order; the hop from slot 7 back to slot 0 is dashed. The home slot of the
 * op's key carries a "home" tag.
 */
export function ProbeRenderer({ frame, width, hovered, onHover, mode }: RendererProps<ProbeState>) {
  const thumb = mode === "thumb";
  const s = frame.state;
  const n = s.slots.length;
  const g = probeGeometry(n, width, thumb);
  const xOf = (i: number) => g.x0 + i * (g.cell + GAP);
  const [line1, line2] = probeHeader(s);
  const hops = s.path.slice(1).map((to, k) => ({ from: s.path[k] as number, to }));

  return (
    <VizSvg width={width} height={g.height}>
      {!thumb && (
        <>
          <text className="viz-label" x={PAD} y={PAD + 12}>
            {line1}
          </text>
          <text className="viz-label" x={PAD} y={PAD + 30}>
            {line2}
          </text>
        </>
      )}
      {hops.map(({ from, to }, k) => {
        const a = { x: xOf(from) + g.cell / 2, y: g.top - 3 };
        const b = { x: xOf(to) + g.cell / 2, y: g.top - 3 };
        const dist = Math.abs(b.x - a.x);
        const h = Math.min((thumb ? 24 : ARC) * 1.4, 16 + 0.14 * dist);
        const wrap = to < from;
        return <Arrow key={`hop-${k}`} from={a} to={b} bend={wrap ? h : -h} dashed={wrap} role="current" thumb={thumb} />;
      })}
      {s.slots.map((slot, i) => {
        const id = slotId(i);
        const x = xOf(i);
        const role = frame.roles[id] ?? (slot === "deleted" ? "muted" : undefined);
        const st = roleStyle(role);
        const text = slot === null ? "" : slot === "deleted" ? "del" : String(slot);
        return (
          <g
            key={id}
            className="viz-g"
            data-id={thumb ? undefined : id}
            data-role={role ?? undefined}
            style={{ transform: `translate(${x}px, ${g.top}px)` }}
            onPointerEnter={thumb ? undefined : () => onHover(id)}
            onPointerLeave={thumb ? undefined : () => onHover(null)}
          >
            {slot === null && !role ? (
              <rect
                width={g.cell}
                height={g.cell}
                rx={6}
                fill="none"
                stroke="var(--viz-node-border)"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            ) : (
              <RoleShape shape={{ kind: "rect", w: g.cell, h: g.cell }} role={role} thumb={thumb} hovered={hovered === id} />
            )}
            {text && (
              <text
                className={slot === "deleted" ? "viz-label" : "viz-text"}
                x={g.cell / 2}
                y={g.cell / 2}
                dy="0.35em"
                textAnchor="middle"
                style={{ fill: st.textFill }}
              >
                {text}
              </text>
            )}
            {!thumb && (
              <text className="viz-label" x={g.cell / 2} y={g.cell + 15} textAnchor="middle">
                {i}
              </text>
            )}
          </g>
        );
      })}
      {!thumb && s.home !== null && <PointerTag label="home" x={xOf(s.home) + g.cell / 2} y={g.top + g.cell + 20} side="below" />}
    </VizSvg>
  );
}
