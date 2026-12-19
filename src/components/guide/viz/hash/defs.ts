// Visualization definitions the hash tables lesson hands to <Viz def={...}>.
import type { ComponentType } from "react";

import type { VizClientProps, VizDefinition } from "@/lib/guide/contracts";
import {
  hashChainModel,
  hashProbeModel,
  hashResizeModel,
  type ChainState,
  type HashOpsInput,
  type ProbeState,
} from "@/lib/guide/traces/hash";

import { LazyHashPlayer } from "./LazyPlayer";

// One client player serves the three models; it picks the model by vizId.
const client = LazyHashPlayer as unknown as ComponentType<VizClientProps<HashOpsInput>>;

export const hashChain: VizDefinition<ChainState, HashOpsInput> = { model: hashChainModel, Client: client };
export const hashResize: VizDefinition<ChainState, HashOpsInput> = { model: hashResizeModel, Client: client };
export const hashProbe: VizDefinition<ProbeState, HashOpsInput> = { model: hashProbeModel, Client: client };
