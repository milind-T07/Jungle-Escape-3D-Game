export class ObjectPool<T> {
  private readonly available: T[] = [];
  private readonly active = new Set<T>();
  private readonly factory: () => T;
  private readonly resetFn: (item: T) => void;
  private readonly disposeFn?: (item: T) => void;

  constructor(
    factory: () => T,
    resetFn: (item: T) => void,
    initialSize = 0,
    disposeFn?: (item: T) => void
  ) {
    this.factory = factory;
    this.resetFn = resetFn;
    this.disposeFn = disposeFn;

    for (let i = 0; i < initialSize; i += 1) {
      const item = this.factory();
      this.resetFn(item);
      this.available.push(item);
    }
  }

  acquire(): T {
    const item = this.available.pop() ?? this.factory();
    this.active.add(item);
    return item;
  }

  release(item: T): void {
    if (!this.active.delete(item)) return;
    this.resetFn(item);
    this.available.push(item);
  }

  releaseAll(): void {
    for (const item of this.active) {
      this.resetFn(item);
      this.available.push(item);
    }
    this.active.clear();
  }

  forEachActive(cb: (item: T) => void): void {
    for (const item of this.active) {
      cb(item);
    }
  }

  getActiveItems(): T[] {
    return Array.from(this.active);
  }

  get activeCount(): number {
    return this.active.size;
  }

  get totalCount(): number {
    return this.active.size + this.available.length;
  }

  dispose(): void {
    if (this.disposeFn) {
      for (const item of this.active) this.disposeFn(item);
      for (const item of this.available) this.disposeFn(item);
    }
    this.active.clear();
    this.available.length = 0;
  }
}
