class Node:
    def __init__(self, value, next=None):
        self.value = value
        self.next = next


def fast_slow(head):
    slow = fast = head
    while fast is not None and fast.next is not None:  # @line fastslow.check
        slow = slow.next  # @line fastslow.slow
        fast = fast.next.next  # @line fastslow.fast
        if slow is fast:  # @line fastslow.meet
            return True, slow.value  # a cycle: where they met
    return False, slow.value  # @line fastslow.end


def check(values, loop_to):
    nodes = [Node(value) for value in values]
    for a, b in zip(nodes, nodes[1:]):
        a.next = b
    if loop_to is not None:
        nodes[-1].next = nodes[loop_to]
    return fast_slow(nodes[0])
