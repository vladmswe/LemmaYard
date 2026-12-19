import type { LessonMeta } from "@/lib/guide/content/types";

export const meta: LessonMeta = {
  slug: "queues-and-deques",
  title: "Queues, circular buffers and deques",
  summary:
    "First in, first out without shifting: a circular buffer gives O(1) amortized enqueue (the ring grows) and O(1) dequeue; a deque works at both ends.",
  track: "linear",
  order: 6,
  prerequisites: ["stacks"],
  minutes: 25,
  status: "published",
  practice: [
    { slug: "knight-through-walls", why: "Breadth-first search: a queue hands out squares in order of moves taken, so the first time you reach T the count is the smallest." },
    { slug: "largest-island-coastline", why: "Flood-fill each island from a queue of land squares to measure its area and coastline." },
    { slug: "ladder-word-routes", why: "Breadth-first search level by level (a queue, or one list per level), counting the shortest routes into each word." },
  ],
  updated: "2026-10-18",
};
