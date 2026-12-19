import type { GlossaryEntry } from "@/lib/guide/content/types";

export const glossary: readonly GlossaryEntry[] = [
  {
    id: "linked-list",
    term: "Linked list",
    definition: "A sequence stored as separate nodes, each holding a value and a pointer to the next node; the order lives only in the pointers.",
  },
  {
    id: "list-node",
    term: "Node",
    definition: "One element of a linked list: a value plus a next pointer (and a prev pointer in a doubly linked list).",
  },
  {
    id: "list-head",
    term: "Head",
    definition: "The first node of a linked list, or the variable that points at it; the list is everything reachable from the head.",
  },
  {
    id: "doubly-linked-list",
    term: "Doubly linked list",
    definition: "A linked list whose nodes also point at the previous node, so a node can be unlinked without walking to it and the list can be walked backwards.",
  },
  {
    id: "list-cycle",
    term: "Cycle (in a list)",
    definition: "A list whose last node points back at an earlier node instead of null, so a walk that waits for null never ends.",
  },
  {
    id: "fast-slow-pointers",
    term: "Fast and slow pointers",
    definition: "Two pointers that walk a list at one and two nodes per step: they meet if the list has a cycle, and otherwise the slow one stops at the middle.",
  },
];
