"use client";

import { TracePlayer } from "@/components/guide/player/TracePlayer";
import type { Trace, VizClientProps } from "@/lib/guide/contracts";
import {
  fastSlowTable,
  listFastSlowModel,
  listOpsModel,
  listOpsTable,
  listReverseModel,
  randomFastSlowInput,
  randomListOpsInput,
  randomReverseInput,
  reverseTable,
  type FastSlowInput,
  type FastSlowState,
  type ListOpsInput,
  type ListOpsState,
  type ReverseInput,
  type ReverseState,
} from "@/lib/guide/traces/list";

import { FastSlowRenderer } from "./FastSlowRenderer";
import { OpsRenderer } from "./OpsRenderer";
import { ReverseRenderer } from "./ReverseRenderer";

/** Client player of "list.ops", "list.reverse" and "list.fastslow" (chosen by vizId). */
export function ListPlayer(props: VizClientProps<unknown>) {
  const common = { playerId: props.playerId, code: props.code, hint: props.hint };
  if (props.vizId === "list.reverse") {
    return (
      <TracePlayer<ReverseState, ReverseInput>
        {...common}
        model={listReverseModel}
        Renderer={ReverseRenderer}
        initialInput={props.initialInput as ReverseInput}
        initialTrace={props.initialTrace as Trace<ReverseState>}
        toTable={reverseTable}
        randomInput={randomReverseInput}
      />
    );
  }
  if (props.vizId === "list.fastslow") {
    return (
      <TracePlayer<FastSlowState, FastSlowInput>
        {...common}
        model={listFastSlowModel}
        Renderer={FastSlowRenderer}
        initialInput={props.initialInput as FastSlowInput}
        initialTrace={props.initialTrace as Trace<FastSlowState>}
        toTable={fastSlowTable}
        randomInput={randomFastSlowInput}
      />
    );
  }
  return (
    <TracePlayer<ListOpsState, ListOpsInput>
      {...common}
      model={listOpsModel}
      Renderer={OpsRenderer}
      initialInput={props.initialInput as ListOpsInput}
      initialTrace={props.initialTrace as Trace<ListOpsState>}
      toTable={listOpsTable}
      randomInput={randomListOpsInput}
    />
  );
}
