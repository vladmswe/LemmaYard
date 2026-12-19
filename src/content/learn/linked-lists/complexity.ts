import type { ComplexityTableData } from "@/lib/guide/content/types";

export const tables: readonly ComplexityTableData[] = [
  {
    id: "list-ops",
    caption: "Cost of singly linked list operations (n nodes)",
    rows: [
      {
        op: "access or insert at index i",
        cells: [
          { bound: "O(n)", q: "worst" },
          { bound: "O(1)", q: "best", cond: "i = 0" },
        ],
        why: "prev follows next i times before the two writes: insert 2 5 visited 2 nodes, then wrote 2 pointers.",
      },
      {
        op: "insert after a node you hold",
        cells: [{ bound: "O(1)", q: "worst" }],
        why: "node.next = prev.next, then prev.next = node: two pointer writes, and no node moves.",
      },
      {
        op: "delete by value",
        cells: [{ bound: "O(n)", q: "worst", cond: "walk to it" }],
        why: "prev looks one node ahead until it finds the value: the missing 4 cost 3 comparisons in a list of 3.",
      },
      {
        op: "delete the node after one you hold",
        cells: [{ bound: "O(1)", q: "worst" }],
        why: "One write, prev.next = prev.next.next. A doubly linked list can also delete the node you hold in O(1).",
      },
      {
        op: "find a value",
        cells: [{ bound: "O(n)", q: "worst" }],
        why: "Walk from the head and compare each node: find 7 took 3 comparisons.",
      },
      {
        op: "reverse",
        cells: [
          { bound: "O(n)", q: "worst", cond: "time" },
          { bound: "O(1)", q: "worst", cond: "extra space" },
        ],
        why: "Each node is visited once and gets one pointer write: 5 writes for 5 nodes, with three pointer variables.",
      },
      {
        op: "fast and slow pointers",
        cells: [
          { bound: "O(n)", q: "worst", cond: "time" },
          { bound: "O(1)", q: "worst", cond: "extra space" },
        ],
        why: "At most n rounds: fast reaches null within n/2 of them, or catches slow before slow finishes one lap of the cycle (4 rounds for the 6 default nodes).",
      },
    ],
    space: "O(n): one node per value, each with a next pointer (two pointers in a doubly linked list)",
    notes: [
      "Insert at the end is O(1) only if you keep a tail pointer; without one you walk the whole list first.",
    ],
  },
];
