"use client";

import { TracePlayer } from "@/components/guide/player/TracePlayer";
import type { Trace, VizClientProps } from "@/lib/guide/contracts";
import {
  chainTable,
  hashChainModel,
  hashProbeModel,
  hashResizeModel,
  probeTable,
  randomChainInput,
  randomProbeInput,
  type ChainState,
  type HashOpsInput,
  type ProbeState,
} from "@/lib/guide/traces/hash";

import { ChainRenderer } from "./ChainRenderer";
import { ProbeRenderer } from "./ProbeRenderer";

/** Client player of "hash.chain", "hash.resize" and "hash.probe" (chosen by vizId). */
export function HashPlayer(props: VizClientProps<unknown>) {
  const common = {
    playerId: props.playerId,
    code: props.code,
    hint: props.hint,
    initialInput: props.initialInput as HashOpsInput,
  };
  if (props.vizId === "hash.probe") {
    return (
      <TracePlayer<ProbeState, HashOpsInput>
        {...common}
        model={hashProbeModel}
        Renderer={ProbeRenderer}
        initialTrace={props.initialTrace as Trace<ProbeState>}
        toTable={probeTable}
        randomInput={randomProbeInput}
      />
    );
  }
  return (
    <TracePlayer<ChainState, HashOpsInput>
      {...common}
      model={props.vizId === "hash.resize" ? hashResizeModel : hashChainModel}
      Renderer={ChainRenderer}
      initialTrace={props.initialTrace as Trace<ChainState>}
      toTable={chainTable}
      randomInput={randomChainInput}
    />
  );
}
