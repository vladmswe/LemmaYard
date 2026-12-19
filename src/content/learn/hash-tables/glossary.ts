import type { GlossaryEntry } from "@/lib/guide/content/types";

export const glossary: readonly GlossaryEntry[] = [
  {
    id: "hash-table",
    term: "Hash table",
    definition: "An array of buckets plus a hash function that picks the bucket for each key, so a key is found without searching the whole collection.",
  },
  {
    id: "hash-function",
    term: "Hash function",
    definition: "A function that turns a key into a number; the table reduces it to a bucket index, for example with key mod m. Equal keys must get equal hashes.",
  },
  {
    id: "bucket",
    term: "Bucket",
    definition: "One position of a hash table's array; it holds the keys whose hash leads there (a chain, or a single slot with open addressing).",
  },
  {
    id: "collision",
    term: "Collision",
    definition: "Two different keys that land in the same bucket. Collisions are normal; a hash table needs a rule to handle them.",
  },
  {
    id: "separate-chaining",
    term: "Separate chaining",
    definition: "Collision handling where every bucket keeps a list (chain) of all keys that hash to it.",
  },
  {
    id: "open-addressing",
    term: "Open addressing",
    definition: "Collision handling where every key lives in the array itself; a taken slot sends the key on to other slots in a fixed probe order.",
  },
  {
    id: "linear-probing",
    term: "Linear probing",
    definition: "Open addressing that tries slots h, h + 1, h + 2, ... modulo the table size until it finds the key or an empty slot.",
  },
  {
    id: "tombstone",
    term: "Tombstone",
    definition: "A marker left in a slot when open addressing removes a key, so searches keep probing past it instead of stopping too early.",
  },
  {
    id: "load-factor",
    term: "Load factor",
    definition: "Keys divided by buckets (n / m). Tables grow when it passes a limit such as 0.75, which keeps chains and probe runs short.",
  },
  {
    id: "rehash",
    term: "Rehash",
    definition: "Move every key to its bucket in a bigger table after a resize: the bucket depends on the table size, so each key is hashed again.",
  },
];
