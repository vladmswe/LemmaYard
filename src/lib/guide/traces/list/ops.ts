// Generator of "list.ops": insert at an index, delete the first node with a
// value, and find a value, on a singly linked list that starts with a
// sentinel node. Because the sentinel always sits in front of the first node,
// every insert and delete has a `prev` node, even at the head.
import type { Counters, ElementId, Frame, PredictPrompt, Trace } from "../../contracts";

import { mentions, picture, plural, type ListBoard } from "./picture";
import {
  NULL_ID,
  SENTINEL_ID,
  linkId,
  listOpLabel,
  nodeId,
  type ListOp,
  type ListOpsInput,
  type ListOpsState,
} from "./types";

export interface ListOpsResult {
  readonly values: number[]; // head first, after the last op
  /** One entry per op: null for an insert, true / false for a delete, the index or -1 for a find, "error" for a failed insert. */
  readonly outputs: (number | boolean | null | "error")[];
}

type PromptKind = "insert-order" | "delete-next";

/** Dry run: the first insert that succeeds asks about the order of the writes, the first delete that unlinks asks where prev.next ends up. */
function planPrompts(input: ListOpsInput): Map<number, { kind: PromptKind; answer?: string; wrong?: string }> {
  const out = new Map<number, { kind: PromptKind; answer?: string; wrong?: string }>();
  const list = input.start.slice();
  let insertAsked = false;
  let deleteAsked = false;
  input.ops.forEach((op, k) => {
    if (op.kind === "insert") {
      if (op.index > list.length) return;
      if (!insertAsked) {
        insertAsked = true;
        out.set(k, { kind: "insert-order" });
      }
      list.splice(op.index, 0, op.value);
    } else if (op.kind === "delete") {
      const at = list.indexOf(op.value);
      if (at === -1) return;
      const after = at + 1 < list.length ? String(list[at + 1]) : "null";
      if (!deleteAsked && after !== String(op.value)) {
        deleteAsked = true;
        out.set(k, { kind: "delete-next", answer: after, wrong: String(op.value) });
      }
      list.splice(at, 1);
    }
  });
  return out;
}

export function generateListOps(input: ListOpsInput): Trace<ListOpsState, ListOpsResult> {
  const planned = planPrompts(input);
  let created = 0;
  const board: ListBoard = { values: new Map(), next: new Map(), row: [SENTINEL_ID], lifted: null };
  let prevId: ElementId = SENTINEL_ID;
  for (const v of input.start) {
    const id = nodeId(created++);
    board.values.set(id, v);
    board.next.set(prevId, id);
    board.row.push(id);
    prevId = id;
  }
  board.next.set(prevId, NULL_ID);
  board.row.push(NULL_ID);
  /** A node unlinked by the last delete, still drawn faded until the next op starts. */
  let unlinked: ElementId | null = null;

  let op: string | null = null;
  let out: string | null = null;
  let completed = 0;
  let nodesVisited = 0;
  let comparisons = 0;
  let pointerWrites = 0;
  let allocations = 0;
  let keyLeft = 3;
  const outputs: (number | boolean | null | "error")[] = [];
  const frames: Frame<ListOpsState>[] = [];
  const quietText: (string | undefined)[] = [];

  /** Values reachable from the sentinel, head first. */
  const listed = (): number[] => {
    const vals: number[] = [];
    let cur = board.next.get(SENTINEL_ID);
    while (cur !== undefined && cur !== NULL_ID) {
      vals.push(board.values.get(cur) as number);
      cur = board.next.get(cur);
    }
    return vals;
  };
  const counters = (): Counters => ({ nodesVisited, comparisons, pointerWrites, allocations });
  const push = (f: Omit<Frame<ListOpsState>, "state" | "counters"> & { quiet?: string }) => {
    const { quiet, ...rest } = f;
    quietText[frames.length] = quiet;
    frames.push({
      ...rest,
      state: { pic: picture(board, rest.pointers ?? {}), values: listed(), op, out, completed },
      counters: counters(),
    });
  };
  const takeKey = (): { key?: true } => (keyLeft-- > 0 ? { key: true } : {});
  const name = (id: ElementId) => (id === SENTINEL_ID ? "the sentinel" : String(board.values.get(id)));
  /** Brings the row back in list order: the last insert's node drops into place, an unlinked node disappears. */
  const settle = () => {
    if (board.lifted) {
      board.row.splice(board.lifted.slot, 0, board.lifted.id);
      board.lifted = null;
    }
    if (unlinked !== null) {
      board.row = board.row.filter((id) => id !== unlinked);
      unlinked = null;
    }
  };

  push({
    roles: {},
    pointers: { head: board.next.get(SENTINEL_ID) === NULL_ID ? null : (board.next.get(SENTINEL_ID) as ElementId) },
    line: null,
    phase: "Start",
    narration: `We run ${plural(input.ops.length, "op")} on a list of ${plural(input.start.length, "node")}. The sentinel S sits in front of the first node and holds no value.`,
    key: true,
  });

  input.ops.forEach((o: ListOp, k) => {
    settle();
    op = listOpLabel(o);
    out = null;
    const plan = planned.get(k);

    if (o.kind === "insert") {
      let prev: ElementId = SENTINEL_ID;
      for (let step = 0; step < o.index; step++) {
        const nxt = board.next.get(prev) as ElementId;
        if (nxt === NULL_ID) {
          completed++;
          out = "error";
          outputs.push("error");
          push({
            roles: { [prev]: "error" },
            pointers: { prev },
            line: "list.insert.range",
            phase: "Index out of range",
            narration: `insert ${o.index}: after ${plural(step, "step")} prev is at ${name(prev)}, and its next is null. The list has only ${plural(step, "node")}, so our code raises an error.`,
            ...takeKey(),
          });
          return;
        }
        prev = nxt;
        nodesVisited++;
        push({
          roles: { [prev]: "current" },
          pointers: { prev },
          line: "list.insert.walk",
          phase: "Walk to the spot",
          narration: `${op}: prev steps to ${name(prev)} (step ${step + 1} of ${o.index}). There is no index to jump to: only next pointers to follow.`,
          quiet: `prev steps along one next pointer (step ${step + 1} of ${o.index}).`,
        });
      }
      const id = nodeId(created++);
      board.values.set(id, o.value);
      board.lifted = { id, slot: board.row.indexOf(prev) + 1 };
      allocations++;
      push({
        roles: { [id]: "new", [prev]: "current" },
        pointers: { prev },
        line: "list.insert.new",
        phase: "Create the node",
        narration: `prev stops at ${name(prev)}, the node before index ${o.index}. Create a node for ${o.value}; it is not linked to anything yet.`,
        quiet: `prev stops at the node before index ${o.index}. Create the new node; it is not linked to anything yet.`,
      });
      const succ = board.next.get(prev) as ElementId;
      board.next.set(id, succ);
      pointerWrites++;
      const prompt: PredictPrompt | undefined =
        plan?.kind === "insert-order"
          ? {
              id: "list-insert-order",
              question: `The node for ${o.value} is ready. Which pointer write must come first?`,
              choices: [
                { id: "node-first", label: "node.next = prev.next" },
                { id: "prev-first", label: "prev.next = node" },
              ],
              answerId: "node-first",
              explain:
                "Copy prev's old next into the new node first. Writing prev.next first would overwrite the only pointer to the rest of the list, and it would be lost.",
            }
          : undefined;
      push({
        roles: { [id]: "new", [linkId(id)]: "changed", [prev]: "current" },
        pointers: { prev },
        line: "list.insert.link",
        phase: "Link the new node",
        narration: `node.next = prev.next: the new node now points at ${succ === NULL_ID ? "null, because it goes at the end" : name(succ)}. The list itself has not changed yet.`,
        ...(prompt ? { prompt, ...takeKey() } : {}),
      });
      board.next.set(prev, id);
      pointerWrites++;
      completed++;
      out = `inserted at index ${o.index}`;
      outputs.push(null);
      push({
        roles: { [id]: "new", [linkId(prev)]: "changed", [prev]: "current" },
        pointers: { prev },
        line: "list.insert.attach",
        phase: "Attach it",
        narration: `prev.next = node: ${name(prev)} now points at ${o.value}, so ${o.value} is at index ${o.index}. Two pointer writes, and no other node moved.`,
        ...(prompt ? {} : takeKey()),
      });
      return;
    }

    if (o.kind === "delete") {
      let prev: ElementId = SENTINEL_ID;
      for (;;) {
        const nxt = board.next.get(prev) as ElementId;
        if (nxt === NULL_ID) {
          completed++;
          out = "not found";
          outputs.push(false);
          push({
            roles: { [prev]: "current" },
            pointers: { prev },
            line: "list.delete.missing",
            phase: "Not found",
            narration: `prev is at ${name(prev)} and its next is null: no node holds ${o.value}. delete returns False and the list stays as it was.`,
          });
          return;
        }
        nodesVisited++;
        comparisons++;
        const value = board.values.get(nxt) as number;
        if (value !== o.value) {
          push({
            roles: { [prev]: "current", [nxt]: "compared" },
            pointers: { prev },
            line: "list.delete.compare",
            phase: "Look one node ahead",
            narration: `prev is at ${name(prev)}. prev.next holds ${value}, not ${o.value}, so prev moves on to it.`,
            quiet: `prev looks one node ahead: no match yet, so it moves on.`,
          });
          prev = nxt;
          continue;
        }
        push({
          roles: { [prev]: "current", [nxt]: "compared" },
          pointers: { prev },
          line: "list.delete.compare",
          phase: "Found it",
          narration: `prev is at ${name(prev)}. prev.next holds ${o.value}: a match. We stop one node early on purpose, because prev's pointer is the one to change.`,
          quiet: `prev.next holds ${o.value}: a match. We stop one node early on purpose, because prev's pointer is the one to change.`,
        });
        const after = board.next.get(nxt) as ElementId;
        board.next.set(prev, after);
        pointerWrites++;
        unlinked = nxt;
        completed++;
        out = "deleted";
        outputs.push(true);
        const prompt: PredictPrompt | undefined =
          plan?.kind === "delete-next" && plan.answer !== undefined && plan.wrong !== undefined
            ? (() => {
                const labels = [...new Set([plan.answer, plan.wrong, "null"])];
                const choices = labels.map((label, j) => ({ id: ["after", "same", "null"][j] as string, label }));
                return {
                  id: "list-delete-next",
                  question: `prev.next = prev.next.next runs next. Where will prev.next point?`,
                  choices,
                  answerId: "after",
                  explain: `prev.next skips the node holding ${o.value} and points at what came after it: ${plan.answer === "null" ? "null, since it was the last node" : `the node holding ${plan.answer}`}.`,
                };
              })()
            : undefined;
        push({
          roles: { [nxt]: "removed", [linkId(nxt)]: "removed", [linkId(prev)]: "changed", [prev]: "current" },
          pointers: { prev },
          line: "list.delete.unlink",
          phase: "Unlink",
          narration: `prev.next = prev.next.next: ${name(prev)} now points past ${o.value}, at ${after === NULL_ID ? "null" : name(after)}. Nothing points at ${o.value} any more, so it is gone from the list.`,
          ...(prompt ? { prompt } : {}),
          ...takeKey(),
        });
        return;
      }
    }

    // find
    let cur = board.next.get(SENTINEL_ID) as ElementId;
    let index = 0;
    while (cur !== NULL_ID) {
      nodesVisited++;
      comparisons++;
      const value = board.values.get(cur) as number;
      if (value === o.value) {
        completed++;
        out = `index ${index}`;
        outputs.push(index);
        push({
          roles: { [cur]: "done" },
          pointers: { node: cur },
          line: "list.find.compare",
          phase: "Found",
          narration: `The node holds ${o.value}: found at index ${index} after ${plural(index + 1, "comparison")}. Finding a value means walking from the head.`,
        });
        return;
      }
      push({
        roles: { [cur]: "compared" },
        pointers: { node: cur },
        line: "list.find.compare",
        phase: "Walk and compare",
        narration: `${op}: index ${index} holds ${value}, not ${o.value}. Follow next to the following node.`,
        quiet: "Not a match. Follow next to the following node.",
      });
      cur = board.next.get(cur) as ElementId;
      index++;
    }
    completed++;
    out = "not found";
    outputs.push(-1);
    push({
      roles: {},
      pointers: { node: null },
      line: "list.find.missing",
      phase: "Not found",
      narration: `node is null: we walked all ${plural(index, "node")} without meeting ${o.value}. find returns -1.`,
    });
  });

  // A prompt is asked while the frame before it is on screen: that frame's text must not give the answer away.
  frames.forEach((f, i) => {
    const p = f.prompt;
    const prev = frames[i - 1];
    const quiet = quietText[i - 1];
    if (!p || !prev || quiet === undefined) return;
    const answer = p.choices.find((c) => c.id === p.answerId)?.label ?? "";
    if (mentions(prev.narration, answer)) frames[i - 1] = { ...prev, narration: quiet };
  });

  settle();
  op = null;
  const values = listed();
  push({
    roles: {},
    pointers: { head: values.length ? (board.next.get(SENTINEL_ID) as ElementId) : null },
    line: null,
    phase: "Done",
    narration: `Done after ${plural(input.ops.length, "op")}. ${values.length ? `From the head the list reads ${values.join(" → ")} → null.` : "The list is empty: the sentinel points at null."}`,
    key: true,
  });
  return { vizId: "list.ops", frames, result: { values, outputs } };
}

