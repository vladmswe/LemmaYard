class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def reverse(head):
    prev = None
    curr = head
    while curr is not None:
        next_node = curr.next  # @line reverse.save
        curr.next = prev  # @line reverse.flip
        prev = curr  # @line reverse.advance
        curr = next_node  # @line reverse.advance
    return prev  # @line reverse.done


def reverse_values(values):
    head = None
    for value in reversed(values):
        head = Node(value, head)
    out = []
    node = reverse(head)
    while node is not None:
        out.append(node.value)
        node = node.next
    return out
