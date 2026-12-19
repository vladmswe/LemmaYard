import type { QuizData } from "@/lib/guide/content/types";

export const quizzes: readonly QuizData[] = [
  {
    id: "hash-tables-check",
    questions: [
      {
        id: "ht-chain-length",
        kind: "single",
        prompt: "A chained hash set has 8 buckets and puts key k in bucket k mod 8. You add 3, 11, 6 and 19. How many keys are in bucket 3?",
        choices: [
          { id: "one", label: "1", feedback: "11 mod 8 is 3 as well, and so is 19 mod 8." },
          { id: "two", label: "2", feedback: "Count 19 too: 19 = 2 × 8 + 3." },
          { id: "three", label: "3", feedback: "Right: 3, 11 and 19 all leave remainder 3; 6 goes to bucket 6." },
          { id: "four", label: "4", feedback: "6 mod 8 is 6, so 6 is in another bucket." },
        ],
        answer: ["three"],
        explain: "3 mod 8 = 3, 11 mod 8 = 3 and 19 mod 8 = 3: three collisions in one chain. 6 lands in bucket 6.",
        predictsState: true,
      },
      {
        id: "ht-probe-slot",
        kind: "single",
        prompt: "A table of 8 slots uses linear probing with home slot k mod 8. Starting empty, you add 5, 13 and 21. Which slot holds 21?",
        choices: [
          { id: "s5", label: "Slot 5", feedback: "Slot 5 is 21's home, but 5 already sits there." },
          { id: "s6", label: "Slot 6", feedback: "13 took slot 6 when it found slot 5 taken." },
          { id: "s7", label: "Slot 7", feedback: "Right: 5 is home, 13 moved to 6, so 21 probes 5, 6 and stops at 7." },
          { id: "s0", label: "Slot 0", feedback: "The probe would only wrap to 0 if slot 7 were taken too." },
        ],
        answer: ["s7"],
        explain: "All three keys share home slot 5. Each one moves right to the first empty slot: 5 stays at 5, 13 goes to 6 and 21 to 7.",
        predictsState: true,
      },
      {
        id: "ht-tombstone",
        kind: "single",
        prompt: "With linear probing, why does remove put a tombstone in the slot instead of making it empty?",
        choices: [
          {
            id: "reach",
            label: "An empty slot would end later searches too early",
            feedback: "Right: keys that were pushed past this slot would become unreachable.",
          },
          { id: "faster", label: "Writing a tombstone is faster than clearing a slot", feedback: "Both are a single write; the reason is correctness." },
          { id: "order", label: "It keeps the keys in insertion order", feedback: "Hash tables do not keep keys in order by slot." },
        ],
        answer: ["reach"],
        explain: "find stops at the first empty slot. If a removed key left a gap, a key that had probed past it would no longer be found.",
      },
      {
        id: "ht-grow",
        kind: "single",
        prompt: "A chained set starts with 8 buckets and doubles whenever an add would push the load factor above 0.75. It holds 6 keys, and you add a seventh new key. How many buckets does it have afterwards?",
        choices: [
          { id: "8", label: "8", feedback: "7 keys in 8 buckets is a load factor of 0.875, above the limit." },
          { id: "9", label: "9", feedback: "The table doubles; it never grows by one bucket." },
          { id: "16", label: "16", feedback: "Right: 7 / 8 > 0.75, so the table doubles to 16 and rehashes all keys." },
          { id: "32", label: "32", feedback: "One doubling is enough: 7 / 16 is well below 0.75." },
        ],
        answer: ["16"],
        explain: "6 keys in 8 buckets is exactly 0.75, which is allowed. The seventh key would make it 0.875, so the table grows to 16 buckets first.",
        predictsState: true,
      },
      {
        id: "ht-amortized",
        kind: "single",
        prompt: "A grow rehashes every key, which costs O(n). Why is add still O(1) amortized?",
        choices: [
          {
            id: "doubling",
            label: "Doubling makes grows rare: after one, the next comes only after as many adds again",
            feedback: "Right: this is the same aggregate argument as for a dynamic array.",
          },
          { id: "lazy", label: "The keys are moved later, one per find", feedback: "Our table moves every key during the grow itself." },
          { id: "cheap", label: "Rehashing a key costs nothing because its hash is stored", feedback: "Even a stored hash must be reduced to a new bucket and moved." },
        ],
        answer: ["doubling"],
        explain: "After a grow from m to 2m buckets, about 0.75 m more keys fit before the next grow. Their cheap adds pay for the O(n) rehash, as with a dynamic array.",
        recall: "dynamic-arrays",
      },
    ],
  },
];
