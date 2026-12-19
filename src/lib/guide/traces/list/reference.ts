// Obviously-correct linked-list results used only by tests: plain arrays and index arithmetic.
import type { FastSlowInput, ListOpsInput } from "./types";

export interface ListRefResult {
  readonly values: number[];
  readonly outputs: (number | boolean | null | "error")[];
  /** The list after each op. */
  readonly lists: number[][];
}

/** insert / delete / find on a JS array. */
export function runListRef(input: ListOpsInput): ListRefResult {
  const list = input.start.slice();
  const outputs: (number | boolean | null | "error")[] = [];
  const lists: number[][] = [];
  for (const op of input.ops) {
    if (op.kind === "insert") {
      if (op.index > list.length) outputs.push("error");
      else {
        list.splice(op.index, 0, op.value);
        outputs.push(null);
      }
    } else if (op.kind === "delete") {
      const at = list.indexOf(op.value);
      if (at >= 0) list.splice(at, 1);
      outputs.push(at >= 0);
    } else {
      outputs.push(list.indexOf(op.value));
    }
    lists.push(list.slice());
  }
  return { values: list, outputs, lists };
}

/** [has a cycle, value where the pointers meet or the middle value]. */
export function refFastSlow(input: FastSlowInput): [boolean, number] {
  const n = input.values.length;
  if (input.loopTo === null) return [false, input.values[Math.floor(n / 2)] as number];
  const succ = (i: number) => (i + 1 < n ? i + 1 : (input.loopTo as number));
  let slow = 0;
  let fast = 0;
  for (let round = 0; round <= 2 * n; round++) {
    slow = succ(slow);
    fast = succ(succ(fast));
    if (slow === fast) return [true, input.values[slow] as number];
  }
  throw new Error("fast never met slow");
}
