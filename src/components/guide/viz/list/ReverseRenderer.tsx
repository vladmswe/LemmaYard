"use client";

import type { RendererProps } from "@/components/guide/player/TracePlayer";
import type { ReverseState } from "@/lib/guide/traces/list/model";

import { ListFigure } from "./ListFigure";

/** list.reverse: the nodes stay put; their arrows turn around one by one. */
export function ReverseRenderer(props: RendererProps<ReverseState>) {
  const s = props.frame.state;
  const header = [
    "Up to prev: already reversed",
    s.done ? "Every pointer turned: return prev" : s.flipped === 0 ? "Nothing turned yet" : "Turning pointers in place",
  ];
  return <ListFigure {...props} header={header} />;
}
