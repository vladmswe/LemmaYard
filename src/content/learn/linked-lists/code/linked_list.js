class Node {
  constructor(value, next = null) {
    this.value = value;
    this.next = next;
  }
}

class LinkedList {
  constructor() {
    this.sentinel = new Node(null); // holds no value; sentinel.next is the head
  }

  insert(index, value) {
    let prev = this.sentinel;
    for (let i = 0; i < index; i++) {
      if (prev.next === null) throw new Error("index out of range"); // @line list.insert.range
      prev = prev.next; // @line list.insert.walk
    }
    const node = new Node(value); // @line list.insert.new
    node.next = prev.next; // @line list.insert.link
    prev.next = node; // @line list.insert.attach
  }

  delete(value) {
    let prev = this.sentinel;
    while (prev.next !== null) {
      if (prev.next.value === value) { // @line list.delete.compare
        prev.next = prev.next.next; // @line list.delete.unlink
        return true;
      }
      prev = prev.next;
    }
    return false; // @line list.delete.missing
  }

  find(value) {
    let node = this.sentinel.next;
    let index = 0;
    while (node !== null) {
      if (node.value === value) return index; // @line list.find.compare
      node = node.next;
      index += 1;
    }
    return -1; // @line list.find.missing
  }

  toList() {
    const out = [];
    for (let node = this.sentinel.next; node !== null; node = node.next) out.push(node.value);
    return out;
  }
}
