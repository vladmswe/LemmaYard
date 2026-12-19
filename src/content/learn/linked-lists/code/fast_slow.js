class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function fastSlow(head) {
  let slow = head;
  let fast = head;
  while (fast !== null && fast.next !== null) { // @line fastslow.check
    slow = slow.next; // @line fastslow.slow
    fast = fast.next.next; // @line fastslow.fast
    if (slow === fast) return [true, slow.value]; // @line fastslow.meet
  }
  return [false, slow.value]; // @line fastslow.end
}

function check(values, loopTo) {
  const nodes = values.map((value) => new Node(value));
  for (let i = 0; i + 1 < nodes.length; i++) nodes[i].next = nodes[i + 1];
  if (loopTo !== null) nodes[nodes.length - 1].next = nodes[loopTo];
  return fastSlow(nodes[0]);
}
