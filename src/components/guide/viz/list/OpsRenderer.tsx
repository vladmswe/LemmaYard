"use client";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import type { ListOpsState } from "@/lib/guide/traces/list/model";

import { ListFigure } from "./ListFigure";

/** list.ops: the list from the sentinel S, with room above the row for a node that is not linked in yet. */
export function OpsRenderer(props: RendererProps<ListOpsState>) {
  const s = props.frame.state;
  const header = [
    `${s.values.length === 1 ? "1 node" : `${s.values.length} nodes`} · S = sentinel`,
    s.op ? `${s.op}${s.out ? ` → ${s.out}` : ""}` : s.completed ? "All ops done" : "No op yet",
  ];
  return <ListFigure {...props} header={header} lift />;
}
