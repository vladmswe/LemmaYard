class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

function reverse(head) {
  let prev = null;
  let curr = head;
  while (curr !== null) {
    const nextNode = curr.next; // @line reverse.save
    curr.next = prev; // @line reverse.flip
    prev = curr; // @line reverse.advance
    curr = nextNode; // @line reverse.advance
  }
  return prev; // @line reverse.done
}

function reverseValues(values) {
  let head = null;
  for (let i = values.length - 1; i >= 0; i--) head = new Node(values[i], head);
  const out = [];
  for (let node = reverse(head); node !== null; node = node.next) out.push(node.value);
  return out;
}
