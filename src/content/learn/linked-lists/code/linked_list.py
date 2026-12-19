class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


class LinkedList:
    def __init__(self):
        self.sentinel = Node(None)  # holds no value; sentinel.next is the head

    def insert(self, index, value):
        prev = self.sentinel
        for _ in range(index):
            if prev.next is None:  # @line list.insert.range
                raise IndexError("index out of range")
            prev = prev.next  # @line list.insert.walk
        node = Node(value)  # @line list.insert.new
        node.next = prev.next  # @line list.insert.link
        prev.next = node  # @line list.insert.attach

    def delete(self, value):
        prev = self.sentinel
        while prev.next is not None:
            if prev.next.value == value:  # @line list.delete.compare
                prev.next = prev.next.next  # @line list.delete.unlink
                return True
            prev = prev.next
        return False  # @line list.delete.missing

    def find(self, value):
        node = self.sentinel.next
        index = 0
        while node is not None:
            if node.value == value:  # @line list.find.compare
                return index
            node = node.next
            index += 1
        return -1  # @line list.find.missing

    def to_list(self):
        out = []
        node = self.sentinel.next
        while node is not None:
            out.append(node.value)
            node = node.next
        return out
