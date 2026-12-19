const DELETED = Symbol("deleted"); // a tombstone: a key was removed from this slot

// A set of non-negative integers in 8 slots, with linear probing.
class LinearProbingSet {
  constructor() {
    this.slots = new Array(8).fill(null);
  }

  add(key) {
    let i = key % this.slots.length; // @line probe.hash
    let free = null; // the first tombstone on the way
    for (let n = 0; n < this.slots.length; n++) {
      const slot = this.slots[i];
      if (slot === null) break; // @line probe.empty
      if (slot === DELETED) { // @line probe.tomb
        if (free === null) free = i;
      } else if (slot === key) { // @line probe.compare
        return false; // @line probe.exists
      }
      i = (i + 1) % this.slots.length;
    }
    if (free === null && this.slots[i] !== null) {
      throw new Error("the table is full"); // @line probe.full
    }
    this.slots[free === null ? i : free] = key; // @line probe.place
    return true;
  }

  has(key) {
    let i = key % this.slots.length; // @line probe.hash
    for (let n = 0; n < this.slots.length; n++) {
      const slot = this.slots[i];
      if (slot === null) return false; // @line probe.empty
      if (slot === key) { // @line probe.compare
        return true; // @line probe.hit
      }
      i = (i + 1) % this.slots.length;
    }
    return false; // @line probe.miss
  }

  remove(key) {
    let i = key % this.slots.length; // @line probe.hash
    for (let n = 0; n < this.slots.length; n++) {
      const slot = this.slots[i];
      if (slot === null) return false; // @line probe.empty
      if (slot === key) { // @line probe.compare
        this.slots[i] = DELETED; // @line probe.unlink
        return true;
      }
      i = (i + 1) % this.slots.length;
    }
    return false; // @line probe.miss
  }

  slotsView() {
    return this.slots.map((s) => (s === DELETED ? "del" : s));
  }
}
