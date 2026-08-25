/**
 * Fixed-capacity 60-point ring buffer to maintain time-series data
 * without unbounded array reallocation.
 */
export class RingBuffer {
  private capacity: number;
  private buffer: number[];
  private head: number;
  private size: number;

  constructor(capacity = 60, initialValue?: number) {
    this.capacity = Math.max(2, capacity);
    this.buffer = new Array(this.capacity);
    this.head = 0;
    this.size = 0;

    if (initialValue !== undefined) {
      for (let i = 0; i < this.capacity; i++) {
        this.push(initialValue);
      }
    }
  }

  public push(value: number): void {
    const safeVal = Number.isFinite(value) ? value : 0;
    this.buffer[this.head] = safeVal;
    this.head = (this.head + 1) % this.capacity;
    if (this.size < this.capacity) {
      this.size++;
    }
  }

  public toArray(): number[] {
    if (this.size === 0) return [];
    if (this.size < this.capacity) {
      return this.buffer.slice(0, this.size);
    }
    const result: number[] = new Array(this.capacity);
    for (let i = 0; i < this.capacity; i++) {
      result[i] = this.buffer[(this.head + i) % this.capacity];
    }
    return result;
  }

  public latest(): number {
    if (this.size === 0) return 0;
    const lastIdx = (this.head - 1 + this.capacity) % this.capacity;
    return this.buffer[lastIdx] ?? 0;
  }

  public min(): number {
    if (this.size === 0) return 0;
    let minVal = Number.POSITIVE_INFINITY;
    for (let i = 0; i < this.size; i++) {
      if (this.buffer[i] < minVal) minVal = this.buffer[i];
    }
    return minVal === Number.POSITIVE_INFINITY ? 0 : minVal;
  }

  public max(): number {
    if (this.size === 0) return 0;
    let maxVal = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < this.size; i++) {
      if (this.buffer[i] > maxVal) maxVal = this.buffer[i];
    }
    return maxVal === Number.NEGATIVE_INFINITY ? 0 : maxVal;
  }

  public average(): number {
    if (this.size === 0) return 0;
    let sum = 0;
    for (let i = 0; i < this.size; i++) {
      sum += this.buffer[i];
    }
    return sum / this.size;
  }
}

/**
 * Utility helper to update an array acting as a 60-point ring buffer in immutable React state.
 */
export function appendRingBuffer(current: number[], newValue: number, maxPoints = 60): number[] {
  const safeVal = Number.isFinite(newValue) ? newValue : 0;
  const next = [...current, safeVal];
  if (next.length > maxPoints) {
    return next.slice(next.length - maxPoints);
  }
  return next;
}
