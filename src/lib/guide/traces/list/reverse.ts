// Generator of "list.reverse": iterative in-place reversal with three
// pointers. Each round saves curr.next, flips curr.next to prev, then moves
// prev and curr one node on. The nodes never move; only their arrows turn.
import type { Counters, ElementId, Frame, PredictPrompt, Trace } from "../../contracts";

import { mentions, picture, plural, type ListBoard } from "./picture";
import { NULL_LEFT_ID, NULL_RIGHT_ID, linkId, nodeId, type ReverseInput, type ReverseState } from "./types";

export function generateReverse(input: ReverseInput): Trace<ReverseState, number[]> {
  const vals = input.values;
  const n = vals.length;
  const ids = vals.map((_, i) => nodeId(i));
  const board: ListBoard = { values: new Map(), next: new Map(), row: [NULL_LEFT_ID, ...ids, NULL_RIGHT_ID], lifted: null };
  ids.forEach((id, i) => {
    board.values.set(id, vals[i] as number);
    board.next.set(id, ids[i + 1] ?? NULL_RIGHT_ID);
  });
  const label = (id: ElementId) => (id.startsWith("nil") ? "null" : String(board.values.get(id)));

  let flipped = 0;
  let done = false;
  let nodesVisited = 0;
  let pointerWrites = 0;
  const frames: Frame<ReverseState>[] = [];
  const quietText: (string | undefined)[] = [];
  const counters = (): Counters => ({ nodesVisited, pointerWrites });
  const push = (f: Omit<Frame<ReverseState>, "state" | "counters"> & { quiet?: string }) => {
    const { quiet, ...rest } = f;
    quietText[frames.length] = quiet;
    frames.push({ ...rest, state: { pic: picture(board, rest.pointers ?? {}), flipped, total: n, done }, counters: counters() });
  };

  const first = ids[0] ?? NULL_RIGHT_ID;
  push({
    roles: {},
    pointers: { prev: NULL_LEFT_ID, curr: first },
    line: null,
    phase: "Start",
    narration: `Reverse a list of ${plural(n, "node")} in place. prev starts at null and curr at the head; every next pointer will be turned around.`,
    key: true,
  });

  let prev: ElementId = NULL_LEFT_ID;
  let curr: ElementId = first;
  ids.forEach((id, i) => {
    const succ = board.next.get(id) as ElementId;
    nodesVisited++;
    push({
      roles: { [id]: "current" },
      pointers: { prev, curr, next: succ },
      line: "reverse.save",
      phase: "Save next",
      narration: `next = curr.next remembers ${label(succ)} before curr's pointer changes; without it the rest of the list would be lost.`,
      quiet: "next = curr.next remembers the rest of the list before curr's pointer changes.",
    });

    const v = board.values.get(id) as number;
    const choices =
      i === 1 && label(prev) !== label(succ)
        ? [
            { id: "prev", label: label(prev) },
            { id: "next", label: label(succ) },
            ...(label(succ) !== "null" ? [{ id: "null", label: "null" }] : []),
          ]
        : null;
    const prompt: PredictPrompt | undefined = choices
      ? {
          id: "reverse-flip",
          question: `curr.next = prev runs next. Where will the node holding ${v} point?`,
          choices,
          answerId: "prev",
          explain: `curr.next takes prev's value, the node just behind it (${label(prev)}). The arrow turns around; next still remembers ${label(succ)}.`,
        }
      : undefined;
    board.next.set(id, prev);
    pointerWrites++;
    flipped++;
    push({
      roles: { [id]: "current", [linkId(id)]: "changed" },
      pointers: { prev, curr, next: succ },
      line: "reverse.flip",
      phase: "Flip the pointer",
      narration:
        i === 0
          ? `curr.next = prev: the old head now points at null. It will be the last node of the reversed list.`
          : `curr.next = prev: ${v} now points back at ${label(prev)}. ${plural(flipped, "pointer")} of ${n} turned.`,
      ...(prompt ? { prompt } : {}),
      ...(i <= 1 ? { key: true } : {}),
    });

    prev = id;
    curr = succ;
    push({
      roles: { [id]: "visited" },
      pointers: { prev, curr },
      line: "reverse.advance",
      phase: "Move on",
      narration: `prev = curr and curr = next: prev moves to ${v}, curr to ${label(succ)}.${succ === NULL_RIGHT_ID ? " curr is null, so the loop ends." : ""}`,
      quiet: succ === NULL_RIGHT_ID ? "prev moves to the last node and curr becomes null, so the loop ends." : "prev and curr both move one node on.",
    });
  });

  done = true;
  const reversed = vals.slice().reverse();
  const last = ids.at(-1);
  const returnPrompt: PredictPrompt | undefined =
    n >= 2 && vals[0] !== vals[n - 1]
      ? {
          id: "reverse-return",
          question: "curr is null and the loop is over. Which node does reverse return as the new head?",
          choices: [
            { id: "first", label: String(vals[0]) },
            { id: "last", label: String(vals[n - 1]) },
            { id: "null", label: "null" },
          ],
          answerId: "last",
          explain: `It returns prev, which stopped on the old tail ${vals[n - 1]}. curr is null, and the old head ${vals[0]} is now the last node.`,
        }
      : undefined;
  push({
    roles: last ? { [last]: "done" } : {},
    pointers: { head: last ?? NULL_LEFT_ID },
    line: "reverse.done",
    phase: "Done",
    narration: n
      ? `return prev: the new head is ${vals[n - 1]}. The list reads ${reversed.join(" → ")} → null, after ${plural(pointerWrites, "pointer write")} and no extra nodes.`
      : "The list is empty: curr starts at null, the loop never runs, and reverse returns null.",
    ...(returnPrompt ? { prompt: returnPrompt } : {}),
    key: true,
  });

  frames.forEach((f, i) => {
    const p = f.prompt;
    const before = frames[i - 1];
    const quiet = quietText[i - 1];
    if (!p || !before || quiet === undefined) return;
    const answer = p.choices.find((c) => c.id === p.answerId)?.label ?? "";
    if (mentions(before.narration, answer)) frames[i - 1] = { ...before, narration: quiet };
  });

  return { vizId: "list.reverse", frames, result: reversed };
}
