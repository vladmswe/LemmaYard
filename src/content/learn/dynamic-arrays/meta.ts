import type { LessonMeta } from "@/lib/guide/content/types";

export const meta: LessonMeta = {
  slug: "dynamic-arrays",
  title: "Dynamic arrays and amortized cost",
  summary:
    "A list that grows on demand: doubling the buffer when it is full keeps appends O(1) amortized, even though one append may copy everything.",
  track: "foundations",
  order: 3,
  prerequisites: ["arrays"],
  minutes: 20,
  status: "published",
  practice: [
    { slug: "squeeze-repeats", why: "Append each block's pieces to a list and join once: n appends cost O(n) amortized in total." },
    { slug: "merge-intervals", why: "The output grows by append; each interval either extends the last one or is appended after it." },
  ],
  updated: "2026-10-17",
};
