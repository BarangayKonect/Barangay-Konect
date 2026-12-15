// QUEUE: First In, First Out (FIFO)
class Queue {
    constructor() {
        this.items = [];
    }

    enqueue(item) {
        this.items.push(item);
    }

    dequeue() {
        return this.items.shift() || null;
    }

    peek() {
        return this.items[0] || null;
    }

    isEmpty() {
        return this.items.length === 0;
    }

    size() {
        return this.items.length;
    }
}

// HASH TABLE: Stores and retrieves records using a key
class HashTable {
    constructor() {
        this.table = new Map();
    }

    set(key, value) {
        this.table.set(key, value);
    }

    get(key) {
        return this.table.get(key);
    }

    has(key) {
        return this.table.has(key);
    }

    delete(key) {
        return this.table.delete(key);
    }

    clear() {
        this.table.clear();
    }
}

// STACK: Last In, First Out (LIFO)
class Stack {
    constructor() {
        this.items = [];
    }

    push(item) {
        this.items.push(item);
    }

    pop() {
        return this.items.pop() || null;
    }

    peek() {
        return this.items[this.items.length - 1] || null;
    }

    isEmpty() {
        return this.items.length === 0;
    }

    size() {
        return this.items.length;
    }
}