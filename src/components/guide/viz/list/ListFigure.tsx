"use client";

import type { ReactNode } from "react";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import { Arrow } from "@/components/guide/svg/Arrow";
import { Cell } from "@/components/guide/svg/Cell";
import { PointerTag } from "@/components/guide/svg/PointerTag";
import { RoleShape } from "@/components/guide/svg/RoleShape";
import { VizSvg } from "@/components/guide/svg/VizSvg";
import { roleStyle } from "@/components/guide/svg/role-style";
import type { ElementId } from "@/lib/guide/contracts";
import { linkId, type ListPicture, type PicNode } from "@/lib/guide/traces/list/model";

import { listLayout, route, type Box } from "./list-layout";

const PAD = 12;
const LINE = 18; // one header line

/**
 * A linked list as boxes and arrows: one box per node (the sentinel shows
 * "S"), "null" markers as plain text, one arrow per next pointer, and the
 * frame's named pointers as tags under their node. Shared by the three
 * renderers of the linked-lists lesson; each adds its own header lines.
 */
export function ListFigure<S extends { pic: ListPicture }>({
  frame,
  width,
  hovered,
  onHover,
  mode,
  header,
  lift = false,
}: RendererProps<S> & { header: readonly string[]; lift?: boolean }) {
  const thumb = mode === "thumb";
  const pic = frame.state.pic;
  const top = PAD + (thumb ? 0 : header.length * LINE + 4);
  const L = listLayout({ width: Math.max(40, width - 2 * PAD), left: PAD, top, slots: pic.slots, lift, thumb });
  const byId = new Map(pic.nodes.map((n) => [n.id, n]));
  const boxOf = (n: PicNode): Box & { row?: number; col?: number } => (n.lifted ? L.lifted(n.slot) : L.slot(n.slot));
  const roles = frame.roles;

  const arrows: ReactNode[] = [];
  for (const n of pic.nodes) {
    if (n.next === null) continue;
    const target = byId.get(n.next);
    if (!target) continue;
    const a = boxOf(n);
    const b = boxOf(target);
    const r = route(L, a, b, Boolean(n.lifted || target.lifted));
    const id = linkId(n.id);
    const role = roles[id];
    const st = roleStyle(role);
    // Keyed by geometry: an arrow whose ends moved is a new element and fades in (.viz-fade-in).
    const key = `${id}:${Math.round(r.from.x)},${Math.round(r.from.y)},${Math.round(r.to.x)},${Math.round(r.to.y)}`;
    arrows.push(
      <g key={key} className="viz-fade-in">
        <circle cx={r.from.x} cy={r.from.y} r={thumb ? 2 : 3} fill={role ? st.stroke : "var(--viz-edge)"} opacity={st.shapeOpacity} />
        <Arrow id={id} from={r.from} to={r.to} bend={r.bend} role={role} thumb={thumb} />
      </g>,
    );
  }

  const boxes: ReactNode[] = [];
  for (const n of pic.nodes) {
    const b = boxOf(n);
    const role = roles[n.id];
    if (n.kind === "null") {
      boxes.push(
        <g
          key={n.id}
          className="viz-g"
          data-id={thumb ? undefined : n.id}
          data-role={role ?? undefined}
          style={{ transform: `translate(${b.x}px, ${b.y}px)` }}
        >
          {role && <RoleShape shape={{ kind: "rect", w: b.w, h: b.h }} role={role} thumb={thumb} />}
          {!thumb && (
            <text className="viz-label" x={b.w / 2} y={b.h / 2} dy="0.35em" textAnchor="middle">
              null
            </text>
          )}
        </g>,
      );
      continue;
    }
    boxes.push(
      <Cell
        key={n.id}
        id={n.id}
        x={b.x}
        y={b.y}
        w={b.w}
        h={b.h}
        value={n.kind === "sentinel" ? "S" : (n.value ?? "")}
        role={role}
        thumb={thumb}
        hovered={hovered === n.id}
        onHover={thumb ? undefined : onHover}
      />,
    );
  }

  const tags: ReactNode[] = [];
  if (!thumb) {
    const names = new Map<ElementId, string[]>();
    for (const [name, id] of Object.entries(frame.pointers ?? {})) {
      if (id === null) continue;
      const n = byId.get(id);
      if (!n || n.lifted) continue;
      names.set(id, [...(names.get(id) ?? []), name]);
    }
    for (const [id, list] of names) {
      const b = boxOf(byId.get(id) as PicNode);
      tags.push(<PointerTag key={`tag-${id}`} label={list.join(", ")} x={b.x + b.w / 2} y={b.y + b.h + 2} side="below" />);
    }
  }

  return (
    <VizSvg width={width} height={top + L.height + PAD}>
      {!thumb &&
        header.map((h, k) => (
          <text key={k} className="viz-label" x={PAD} y={PAD + 12 + k * LINE}>
            {h}
          </text>
        ))}
      {arrows}
      {boxes}
      {tags}
    </VizSvg>
  );
}
