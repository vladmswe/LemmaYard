DELETED = object()  # a tombstone: a key was removed from this slot


class LinearProbingSet:
    """A set of non-negative integers in 8 slots, with linear probing."""

    def __init__(self):
        self.slots = [None] * 8

    def add(self, key):
        i = key % len(self.slots)  # @line probe.hash
        free = None  # the first tombstone on the way
        for _ in range(len(self.slots)):
            slot = self.slots[i]
            if slot is None:  # @line probe.empty
                break
            if slot is DELETED:  # @line probe.tomb
                if free is None:
                    free = i
            elif slot == key:  # @line probe.compare
                return False  # @line probe.exists
            i = (i + 1) % len(self.slots)
        if free is None and self.slots[i] is not None:
            raise OverflowError("the table is full")  # @line probe.full
        self.slots[i if free is None else free] = key  # @line probe.place
        return True

    def contains(self, key):
        i = key % len(self.slots)  # @line probe.hash
        for _ in range(len(self.slots)):
            slot = self.slots[i]
            if slot is None:  # @line probe.empty
                return False
            if slot == key:  # @line probe.compare
                return True  # @line probe.hit
            i = (i + 1) % len(self.slots)
        return False  # @line probe.miss

    def remove(self, key):
        i = key % len(self.slots)  # @line probe.hash
        for _ in range(len(self.slots)):
            slot = self.slots[i]
            if slot is None:  # @line probe.empty
                return False
            if slot == key:  # @line probe.compare
                self.slots[i] = DELETED  # @line probe.unlink
                return True
            i = (i + 1) % len(self.slots)
        return False  # @line probe.miss

    def slots_view(self):
        return ["del" if s is DELETED else s for s in self.slots]
