// Frame building shared by the hash generators: frames are collected first,
// then predict prompts are attached where they give nothing away. A prompt on
// frame k is asked while frame k - 1 is on screen, so its answer must not be
// in that frame's narration, phase or figure header.
import type { Counters, Frame, PredictPrompt } from "../../contracts";

export interface Draft<S> {
  frame: Frame<S>;
  /** Narration without the numbers of this step, used when the next frame's prompt would be given away. */
  readonly quiet?: string;
}

export interface Candidate {
  readonly frame: number; // index of the frame that carries the prompt
  readonly prompt: PredictPrompt;
}

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/** `label` as a whole number or a whole phrase (same rule as the prompt tests). */
export function wholeMatch(label: string): RegExp {
  return /^-?\d+$/.test(label)
    ? new RegExp(`(?<![\\d.])${escape(label)}(?![\\d.])`)
    : new RegExp(`(?<![A-Za-z0-9])${escape(label)}(?![A-Za-z0-9])`, "i");
}

export function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? "" : "s"}`;
}

/** "a", "a and b", "a, b and c". */
export function listText(xs: readonly (string | number)[]): string {
  if (xs.length <= 1) return xs.join("");
  return `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

/**
 * Attaches up to `max` prompts (at most one per prompt id) in candidate order.
 * A candidate is used only if its answer is not in the previous frame's
 * header; a narration that names it is swapped for its quiet text, and the
 * candidate is skipped if that is not possible. Prompt frames become key frames
 * while fewer than `maxKeys` frames are key.
 */
export function attachPrompts<S>(
  drafts: Draft<S>[],
  candidates: readonly Candidate[],
  header: (state: S) => readonly string[],
  max: number,
  maxKeys = 6,
): Frame<S>[] {
  const used = new Set<string>();
  let count = 0;
  let keys = drafts.filter((d) => d.frame.key).length;
  for (const c of candidates) {
    if (count >= max || used.has(c.prompt.id) || c.frame < 1) continue;
    const prev = drafts[c.frame - 1];
    const target = drafts[c.frame];
    if (!prev || !target || target.frame.prompt) continue;
    const answer = c.prompt.choices.find((x) => x.id === c.prompt.answerId)?.label ?? "";
    const re = wholeMatch(answer);
    if (header(prev.frame.state).some((h) => re.test(h)) || re.test(prev.frame.phase)) continue;
    if (re.test(prev.frame.narration)) {
      if (prev.quiet === undefined || re.test(prev.quiet)) continue;
      prev.frame = { ...prev.frame, narration: prev.quiet };
    }
    const key = !target.frame.key && keys < maxKeys ? { key: true } : {};
    if (key.key) keys++;
    target.frame = { ...target.frame, prompt: c.prompt, ...key };
    used.add(c.prompt.id);
    count++;
  }
  return drafts.map((d) => d.frame);
}

export type FrameInput<S> = Omit<Frame<S>, "state" | "counters"> & { quiet?: string };

/** Collects drafts with the current state and counters. */
export function recorder<S>(snap: () => S, counters: () => Counters) {
  const drafts: Draft<S>[] = [];
  const push = (f: FrameInput<S>): number => {
    const { quiet, ...rest } = f;
    drafts.push({ frame: { ...rest, state: snap(), counters: counters() }, ...(quiet !== undefined ? { quiet } : {}) });
    return drafts.length - 1;
  };
  return { drafts, push };
}
