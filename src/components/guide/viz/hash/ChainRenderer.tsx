"use client";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import { Arrow } from "@/components/guide/svg/Arrow";
import { Cell } from "@/components/guide/svg/Cell";
import { RoleShape } from "@/components/guide/svg/RoleShape";
import { VizSvg } from "@/components/guide/svg/VizSvg";
import type { ElementId, Role } from "@/lib/guide/contracts";
import { chainHeader } from "@/lib/guide/traces/hash/headers";
import { bucketId, type ChainState } from "@/lib/guide/traces/hash/types";

import { CHAIN_PAD, chainGeometry, type Box } from "./chain-layout";

/** A bucket of the table: a small box with its index. */
export function BucketBox({
  id,
  box,
  index,
  role,
  thumb,
  hovered,
  onHover,
}: {
  id: ElementId;
  box: Box;
  index: number;
  role?: Role | null;
  thumb: boolean;
  hovered?: boolean;
  onHover?: (id: ElementId | null) => void;
}) {
  return (
    <g
      className="viz-g"
      data-id={thumb ? undefined : id}
      data-role={role ?? undefined}
      style={{ transform: `translate(${box.x}px, ${box.y}px)` }}
      onPointerEnter={onHover ? () => onHover(id) : undefined}
      onPointerLeave={onHover ? () => onHover(null) : undefined}
    >
      <RoleShape shape={{ kind: "rect", w: box.w, h: box.h, rx: 3 }} role={role} thumb={thumb} hovered={hovered} />
      <text className="viz-label" x={box.w / 2} y={box.h / 2} dy="0.35em" textAnchor="middle">
        {index}
      </text>
    </g>
  );
}

/**
 * Separate chaining: one box per bucket (its index inside), each chain of keys
 * linked by arrows. Keys not yet moved by a rehash are drawn muted; keys keep
 * their ids, so a rehash glides them to their new bucket.
 */
export function ChainRenderer({ frame, width, hovered, onHover, mode }: RendererProps<ChainState>) {
  const thumb = mode === "thumb";
  const s = frame.state;
  const geo = chainGeometry(s, width, thumb);
  const pending = new Set(s.pending);
  const [line1, line2] = chainHeader(s);

  return (
    <VizSvg width={width} height={geo.height}>
      {!thumb && (
        <>
          <text className="viz-label" x={CHAIN_PAD} y={CHAIN_PAD + 12}>
            {line1}
          </text>
          <text className="viz-label" x={CHAIN_PAD} y={CHAIN_PAD + 30}>
            {line2}
          </text>
        </>
      )}
      {geo.links.map((l) => (
        <Arrow key={l.key} from={l.from} to={l.to} dashed={l.ghost} thumb={thumb} />
      ))}
      {geo.buckets.map((box, b) => {
        const id = bucketId(b);
        return (
          <BucketBox
            key={id}
            id={id}
            box={box}
            index={b}
            role={frame.roles[id]}
            thumb={thumb}
            hovered={hovered === id}
            onHover={thumb ? undefined : onHover}
          />
        );
      })}
      {geo.items.map(({ item, x, y, w, h }) => (
        <Cell
          key={item.id}
          id={item.id}
          x={x}
          y={y}
          w={w}
          h={h}
          value={item.key}
          role={frame.roles[item.id] ?? (pending.has(item.id) ? "muted" : undefined)}
          thumb={thumb}
          hovered={hovered === item.id}
          onHover={thumb ? undefined : onHover}
        />
      ))}
    </VizSvg>
  );
}
