// Visualization definitions the linked-lists lesson hands to <Viz def={...}>.
import type { ComponentType } from "react";

import type { VizClientProps, VizDefinition } from "@/lib/guide/contracts";
import {
  listFastSlowModel,
  listOpsModel,
  listReverseModel,
  type FastSlowInput,
  type FastSlowState,
  type ListOpsInput,
  type ListOpsState,
  type ReverseInput,
  type ReverseState,
} from "@/lib/guide/traces/list";

import { LazyListPlayer } from "./LazyPlayer";

// One client player serves the three models; it picks the model by vizId.
const client = <I,>() => LazyListPlayer as unknown as ComponentType<VizClientProps<I>>;

export const listOps: VizDefinition<ListOpsState, ListOpsInput> = { model: listOpsModel, Client: client<ListOpsInput>() };
export const listReverse: VizDefinition<ReverseState, ReverseInput> = { model: listReverseModel, Client: client<ReverseInput>() };
export const listFastSlow: VizDefinition<FastSlowState, FastSlowInput> = { model: listFastSlowModel, Client: client<FastSlowInput>() };
