interface Entry<T> { value: T; priority: number; order: number }

// Equal priorities leave in insertion order.
export class MinHeap<T> {
  private readonly heap: Entry<T>[] = []
  private nextOrder = 0

  get size() { return this.heap.length }
  get empty() { return this.size === 0 }

  peek(): T | undefined { return this.heap[0]?.value }

  push(value: T, priority: number) {
    if (!Number.isFinite(priority)) throw new Error('Heap priority must be finite.')
    const entry = { value, priority, order: this.nextOrder++ }
    let index = this.heap.length
    this.heap.push(entry)
    while (index > 0) {
      const parent = (index - 1) >> 1
      const above = this.heap[parent]
      if (!above || !this.before(entry, above)) break
      this.heap[index] = above
      index = parent
    }
    this.heap[index] = entry
  }

  pop(): T | undefined {
    const first = this.heap[0]
    const last = this.heap.pop()
    if (!first || !last || !this.heap.length) return first?.value
    let index = 0
    while (index * 2 + 1 < this.heap.length) {
      let child = index * 2 + 1
      const left = this.heap[child]
      const right = this.heap[child + 1]
      if (left && right && this.before(right, left)) child++
      const below = this.heap[child]
      if (!below || !this.before(below, last)) break
      this.heap[index] = below
      index = child
    }
    this.heap[index] = last
    return first.value
  }

  private before(a: Entry<T>, b: Entry<T>) {
    return a.priority < b.priority || (a.priority === b.priority && a.order < b.order)
  }
}
