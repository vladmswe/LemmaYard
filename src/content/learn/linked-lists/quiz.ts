import type { QuizData } from "@/lib/guide/content/types";

export const quizzes: readonly QuizData[] = [
  {
    id: "linked-lists-check",
    questions: [
      {
        id: "ll-after-ops",
        kind: "single",
        prompt: "A list with a sentinel holds 3 → 9 → 7. You run insert 1 5, then delete 9. What does the list read from the head?",
        choices: [
          { id: "a", label: "3 → 5 → 7", feedback: "Right: 5 goes in at index 1, between 3 and 9, then 9 is unlinked." },
          { id: "b", label: "5 → 3 → 7", feedback: "Index 1 is the second position; index 0 would put 5 in front of 3." },
          { id: "c", label: "3 → 9 → 5 → 7", feedback: "That is the list before delete 9 ran, with 5 one place too far." },
          { id: "d", label: "3 → 7 → 5", feedback: "Nothing moves to the end: insert only rewires the pointers around index 1." },
        ],
        answer: ["a"],
        explain: "prev walks one step to 3, and 5 is linked in after it: 3 → 5 → 9 → 7. Deleting 9 sets 5's next to 7.",
        predictsState: true,
      },
      {
        id: "ll-write-order",
        kind: "single",
        prompt: "You hold prev and a new node. What happens if you run prev.next = node before node.next = prev.next?",
        code: "prev.next = node\nnode.next = prev.next",
        choices: [
          { id: "same", label: "The same list: the order does not matter", feedback: "The second line reads prev.next after it was overwritten." },
          {
            id: "lost",
            label: "The rest of the list is lost and node points at itself",
            feedback: "Right: prev.next is already node, so node.next = node, and nothing points at the old rest any more.",
          },
          { id: "error", label: "Python raises an error", feedback: "Both lines are legal; the bug is silent, which is what makes it dangerous." },
        ],
        answer: ["lost"],
        explain: "Save the old next into the new node first. The first write must not destroy the only pointer to the rest of the list.",
      },
      {
        id: "ll-reverse-state",
        kind: "single",
        prompt: "You reverse 1 → 2 → 3 → 4 with prev, curr and next. After two full rounds of the loop, where are prev and curr?",
        choices: [
          { id: "a", label: "prev on 2, curr on 3", feedback: "Right: 1 and 2 are turned, so prev is on 2 and curr moved on to 3." },
          { id: "b", label: "prev on 1, curr on 2", feedback: "That is after one round." },
          { id: "c", label: "prev on 3, curr on 4", feedback: "That is after three rounds." },
        ],
        answer: ["a"],
        explain: "Each round turns one pointer and moves both prev and curr one node on. After two rounds the list reads 2 → 1 → null behind prev, and curr waits at 3.",
        predictsState: true,
      },
      {
        id: "ll-middle",
        kind: "single",
        prompt: "Fast and slow pointers run on 10 → 20 → 30 → 40 → 50 (no cycle). Where is slow when the loop stops?",
        choices: [
          { id: "20", label: "20", feedback: "fast can still jump after that round: it is on 30, and 30 has a next." },
          { id: "30", label: "30", feedback: "Right: fast stops on 50, whose next is null, after two rounds; slow moved two nodes." },
          { id: "40", label: "40", feedback: "That would take a third round, but fast cannot jump from the last node." },
        ],
        answer: ["30"],
        explain: "Round 1: slow 20, fast 30. Round 2: slow 30, fast 50. fast.next is null, so the loop stops with slow on the middle node.",
        predictsState: true,
      },
      {
        id: "ll-vs-array",
        kind: "multi",
        prompt: "Compared with an array of the same n values, which operations does a singly linked list do faster? Pick all that apply.",
        choices: [
          { id: "front", label: "Insert at the front", feedback: "Right: O(1) for the list, O(n) shifts for the array." },
          { id: "index", label: "Read the value at index i", feedback: "The array computes the address in O(1); the list walks i nodes." },
          { id: "held", label: "Delete the node after one you already hold", feedback: "Right: one pointer write, where an array shifts every later value." },
          { id: "scan", label: "Sum all the values", feedback: "Both are O(n), and the array is usually faster in practice because its cells sit together in memory." },
        ],
        answer: ["front", "held"],
        explain: "A linked list wins where an array must shift values; it loses wherever an array can jump straight to an index.",
        recall: "arrays",
      },
    ],
  },
];
