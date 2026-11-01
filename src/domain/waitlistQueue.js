import { DomainError } from './errors.js';

class QueueNode {
  constructor(value) {
    this.value = value;
    this.next = null;
  }
}

export class Queue {
  #head = null;
  #tail = null;
  #size = 0;

  enqueue(value) {
    const node = new QueueNode(value);

    if (this.#head === null) {
      this.#head = node;
      this.#tail = node;
    } else {
      this.#tail.next = node;
      this.#tail = node;
    }

    this.#size += 1;
    return this.#size;
  }

  dequeue() {
    if (this.#head === null) {
      throw new DomainError('VALIDATION', 'Queue is empty.');
    }

    const current = this.#head;
    this.#head = current.next;

    if (this.#head === null) {
      this.#tail = null;
    }

    this.#size -= 1;
    return current.value;
  }

  peek() {
    return this.#head === null ? undefined : this.#head.value;
  }

  get size() {
    return this.#size;
  }

  [Symbol.iterator]() {
    let current = this.#head;

    return {
      next() {
        if (current === null) {
          return { done: true };
        }

        const value = current.value;
        current = current.next;
        return { value, done: false };
      },
    };
  }
}
