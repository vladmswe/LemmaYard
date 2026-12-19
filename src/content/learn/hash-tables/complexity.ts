import type { ComplexityTableData } from "@/lib/guide/content/types";

export const tables: readonly ComplexityTableData[] = [
  {
    id: "hash-ops",
    caption: "Cost of hash set operations (n keys, m buckets, the load factor kept at most 0.75)",
    rows: [
      {
        op: "find",
        cells: [
          { bound: "O(1)", q: "average", cond: "keys spread evenly" },
          { bound: "O(n)", q: "worst", cond: "all keys in one bucket" },
        ],
        why: "A hash picks one bucket, and an even spread leaves under one key per bucket on average. The 'All in one bucket' preset needs 6 comparisons to find 40.",
      },
      {
        op: "add",
        cells: [
          { bound: "O(1)", q: "amortized", cond: "keys spread evenly" },
          { bound: "O(n)", q: "worst", cond: "a grow, or one long chain" },
        ],
        why: "add first searches the chain, then appends. A grow rehashes all n keys (6 moves in the resize player), but doubling makes grows rare.",
      },
      {
        op: "remove",
        cells: [
          { bound: "O(1)", q: "average", cond: "keys spread evenly" },
          { bound: "O(n)", q: "worst", cond: "all keys in one bucket" },
        ],
        why: "Search the key's chain, then unlink it. With open addressing, overwrite the slot with a tombstone.",
      },
      {
        op: "grow and rehash",
        cells: [{ bound: "O(n + m)", q: "worst" }],
        why: "Allocate twice as many buckets and move every key: one new hash per key, plus a visit to each old bucket.",
      },
      {
        op: "visit every key",
        cells: [{ bound: "O(n + m)", q: "worst" }],
        why: "Iteration walks all m buckets, empty ones included, and every chain.",
      },
    ],
    space: "O(n + m); with doubling and no removals, m stays within a constant factor of n",
    notes: [
      "The average bounds assume a hash function that spreads the keys like random numbers would. An adversary who knows the hash can send keys that all collide.",
      "Linear probing has the same bounds, as long as the load factor stays clearly below 1: probe runs grow sharply as the table fills.",
      "Java's HashMap turns a very long chain into a balanced tree, which caps such a lookup at O(log n) for comparable keys.",
    ],
  },
];
