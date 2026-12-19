// A set of non-negative integers: separate chaining, 8 buckets to start.
class ChainedHashSet {
  constructor() {
    this.buckets = Array.from({ length: 8 }, () => []);
    this.count = 0;
  }

  add(key) {
    let bucket = this.buckets[key % this.buckets.length]; // @line chain.hash
    for (const k of bucket) {
      if (k === key) { // @line chain.compare
        return false; // @line chain.exists
      }
    }
    if ((this.count + 1) / this.buckets.length > 0.75) { // @line chain.grow
      this.grow();
      bucket = this.buckets[key % this.buckets.length]; // @line chain.hash
    }
    bucket.push(key); // @line chain.append
    this.count += 1;
    return true;
  }

  has(key) {
    const bucket = this.buckets[key % this.buckets.length]; // @line chain.hash
    for (const k of bucket) {
      if (k === key) { // @line chain.compare
        return true; // @line chain.hit
      }
    }
    return false; // @line chain.miss
  }

  remove(key) {
    const bucket = this.buckets[key % this.buckets.length]; // @line chain.hash
    for (let i = 0; i < bucket.length; i++) {
      if (bucket[i] === key) { // @line chain.compare
        bucket.splice(i, 1); // @line chain.unlink
        this.count -= 1;
        return true;
      }
    }
    return false; // @line chain.miss
  }

  grow() {
    const old = this.buckets;
    this.buckets = Array.from({ length: 2 * old.length }, () => []);
    for (const bucket of old) {
      for (const k of bucket) {
        this.buckets[k % this.buckets.length].push(k); // @line chain.rehash
      }
    }
  }

  size() {
    return this.count;
  }

  capacity() {
    return this.buckets.length;
  }

  snapshot() {
    return this.buckets.map((bucket) => bucket.slice());
  }
}
