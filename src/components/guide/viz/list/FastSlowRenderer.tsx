"use client";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import type { FastSlowState } from "@/lib/guide/traces/list/model";

import { ListFigure } from "./ListFigure";

/** list.fastslow: slow and fast tags walking the list; a last node that loops back draws an arc. */
export function FastSlowRenderer(props: RendererProps<FastSlowState>) {
  const s = props.frame.state;
  const header = [
    "slow: 1 step per round · fast: 2 steps",
    s.verdict === "cycle" ? "They met: the list has a cycle" : s.verdict === "end" ? "fast reached null: no cycle" : `Rounds so far: ${s.rounds}`,
  ];
  return <ListFigure {...props} header={header} />;
}
