// Generator of "list.fastslow": Floyd's fast and slow pointers. slow moves one
// node per round, fast two. If fast runs off the end there is no cycle, and
// slow stands on the middle node; if fast ever lands on slow, the list loops.
import type { Counters, ElementId, Frame, PredictPrompt, Trace } from "../../contracts";

import { mentions, picture, plural, type ListBoard } from "./picture";
import { NULL_ID, nodeId, type FastSlowInput, type FastSlowState } from "./types";

/** [true, value where they met] for a cycle, [false, value of the middle node] otherwise. */
export type FastSlowResult = [boolean, number];

export function generateFastSlow(input: FastSlowInput): Trace<FastSlowState, FastSlowResult> {
  const vals = input.values;
  const n = vals.length;
  const ids = vals.map((_, i) => nodeId(i));
  const loop = input.loopTo !== null && input.loopTo >= 0 && input.loopTo < n ? input.loopTo : null;
  const board: ListBoard = { values: new Map(), next: new Map(), row: loop === null ? [...ids, NULL_ID] : [...ids], lifted: null };
  ids.forEach((id, i) => {
    board.values.set(id, vals[i] as number);
    board.next.set(id, ids[i + 1] ?? (loop === null ? NULL_ID : (ids[loop] as ElementId)));
  });
  const label = (id: ElementId) => (id === NULL_ID ? "null" : String(board.values.get(id)));
  const last = ids[n - 1] as ElementId;

  let rounds = 0;
  let verdict: FastSlowState["verdict"] = null;
  let nodesVisited = 0;
  let comparisons = 0;
  let wrapAsked = false;
  const frames: Frame<FastSlowState>[] = [];
  const counters = (): Counters => ({ nodesVisited, comparisons });
  const push = (f: Omit<Frame<FastSlowState>, "state" | "counters">) =>
    frames.push({ ...f, state: { pic: picture(board, f.pointers ?? {}), rounds, verdict }, counters: counters() });

  let slow = ids[0] as ElementId;
  let fast = ids[0] as ElementId;
  push({
    roles: {},
    pointers: { slow, fast },
    line: null,
    phase: "Start",
    narration: `Both pointers start at the head of ${plural(n, "node")}. Each round slow moves one node and fast moves two.${loop === null ? "" : " Does the list end, or loop?"}`,
    key: true,
  });

  for (;;) {
    if (fast === NULL_ID || board.next.get(fast) === NULL_ID) {
      verdict = "end";
      push({
        roles: { [fast]: "error" },
        pointers: { slow, fast },
        line: "fastslow.check",
        phase: "fast hits the end",
        narration:
          fast === NULL_ID
            ? "fast is null: it ran off the end of the list, so the loop stops. A list with an end has no cycle."
            : "fast.next is null: fast is on the last node and cannot jump two, so the loop stops. No cycle.",
      });
      push({
        roles: { [slow]: "done" },
        pointers: { slow },
        line: "fastslow.end",
        phase: "Done",
        narration: `return False. fast covered twice the distance, so slow stopped halfway: on ${label(slow)}, the middle node${n % 2 === 0 ? " (the second of the two middle ones)" : ""}.`,
        key: true,
      });
      return { vizId: "list.fastslow", frames, result: [false, board.values.get(slow) as number] };
    }

    rounds++;
    slow = board.next.get(slow) as ElementId;
    nodesVisited++;
    push({
      roles: { [slow]: "current" },
      pointers: { slow, fast },
      line: "fastslow.slow",
      phase: "slow: one step",
      narration: `slow = slow.next: slow steps to ${label(slow)}.`,
    });

    const mid = board.next.get(fast) as ElementId;
    const from = fast;
    fast = board.next.get(mid) as ElementId;
    nodesVisited += 2;
    comparisons++;
    const met = slow === fast;
    let prompt: PredictPrompt | undefined;
    if (!wrapAsked && (from === last || mid === last) && rounds > 1) {
      wrapAsked = true;
      const labels = [...new Set([label(fast), "null", label(mid)])];
      if (labels.length >= 2 && labels.filter((l) => l === label(fast)).length === 1) {
        prompt = {
          id: "fastslow-wrap",
          question: `fast is on ${label(from)}. fast = fast.next.next runs next. Where does fast land?`,
          choices: labels.map((l, k) => ({ id: ["land", "null", "mid"][k] as string, label: l })),
          answerId: "land",
          explain:
            fast === NULL_ID
              ? `The last node's next is null, so two steps from ${label(from)} lead off the end: fast becomes null.`
              : `Follow the arrows: ${label(from)} → ${label(mid)} → ${label(fast)}. The last node points back into the list, so fast goes round again.`,
        };
      }
    } else if (met && loop !== null && wrapAsked && rounds > 1) {
      prompt = {
        id: "fastslow-meet",
        question: `slow is on ${label(slow)}. fast = fast.next.next runs next. Does fast land on slow?`,
        choices: [
          { id: "yes", label: "Yes: they meet" },
          { id: "no", label: "No: fast passes it" },
        ],
        answerId: "yes",
        explain: `fast goes ${label(from)} → ${label(mid)} → ${label(fast)}, the node slow is on. Inside a loop fast gains one node per round, so it cannot jump over slow forever.`,
      };
    }
    // The slow frame is on screen while the prompt is open: it must not name where fast lands.
    if (prompt) {
      const answer = prompt.choices.find((c) => c.id === prompt.answerId)?.label ?? "";
      const before = frames.at(-1) as Frame<FastSlowState>;
      if (mentions(before.narration, answer)) {
        frames[frames.length - 1] = { ...before, narration: "slow = slow.next: slow steps one node on." };
      }
    }
    push({
      roles: { [fast]: met ? "changed" : "current" },
      pointers: { slow, fast },
      line: "fastslow.fast",
      phase: "fast: two steps",
      narration: `fast = fast.next.next: fast jumps from ${label(from)} past ${label(mid)} to ${label(fast)}.${met ? " It lands on slow's node." : ""}`,
      ...(prompt ? { prompt, key: true } : {}),
    });

    if (met) {
      verdict = "cycle";
      push({
        roles: { [slow]: "done" },
        pointers: { slow, fast },
        line: "fastslow.meet",
        phase: "Done",
        narration: `slow is fast: they meet on ${label(slow)} after ${plural(rounds, "round")}. A list with an end could never bring them together, so there is a cycle. return True.`,
        key: true,
      });
      return { vizId: "list.fastslow", frames, result: [true, board.values.get(slow) as number] };
    }
  }
}
