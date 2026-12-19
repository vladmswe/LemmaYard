class ChainedHashSet:
    """A set of non-negative integers: separate chaining, 8 buckets to start."""

    def __init__(self):
        self.buckets = [[] for _ in range(8)]
        self._size = 0

    def add(self, key):
        bucket = self.buckets[key % len(self.buckets)]  # @line chain.hash
        for k in bucket:
            if k == key:  # @line chain.compare
                return False  # @line chain.exists
        if (self._size + 1) / len(self.buckets) > 0.75:  # @line chain.grow
            self._grow()
            bucket = self.buckets[key % len(self.buckets)]  # @line chain.hash
        bucket.append(key)  # @line chain.append
        self._size += 1
        return True

    def contains(self, key):
        bucket = self.buckets[key % len(self.buckets)]  # @line chain.hash
        for k in bucket:
            if k == key:  # @line chain.compare
                return True  # @line chain.hit
        return False  # @line chain.miss

    def remove(self, key):
        bucket = self.buckets[key % len(self.buckets)]  # @line chain.hash
        for i, k in enumerate(bucket):
            if k == key:  # @line chain.compare
                bucket.pop(i)  # @line chain.unlink
                self._size -= 1
                return True
        return False  # @line chain.miss

    def _grow(self):
        old = self.buckets
        self.buckets = [[] for _ in range(2 * len(old))]
        for bucket in old:
            for k in bucket:
                self.buckets[k % len(self.buckets)].append(k)  # @line chain.rehash

    def size(self):
        return self._size

    def capacity(self):
        return len(self.buckets)

    def snapshot(self):
        return [list(bucket) for bucket in self.buckets]
