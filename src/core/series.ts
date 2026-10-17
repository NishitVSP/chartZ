import type { Candle } from './types.ts';
import { bucketStart } from './time.ts';
import { warn } from './warn.ts';

export const MAX_CLOSED = 5000;

export type TickResult =
  | { kind: 'ignored' }
  | { kind: 'updated' }
  | { kind: 'started' } // first forming candle on an empty series
  | { kind: 'closed'; closed: Candle; shifted: number }; // a slot ended; `shifted` oldest candles were trimmed

function isValid(k: Candle): boolean {
  return (
    Number.isFinite(k.t) &&
    Number.isFinite(k.o) &&
    Number.isFinite(k.h) &&
    Number.isFinite(k.l) &&
    Number.isFinite(k.c) &&
    k.l <= Math.min(k.o, k.c) &&
    k.h >= Math.max(k.o, k.c)
  );
}

/**
 * Closed candles in five parallel arrays plus one forming candle.
 * Logical index i is the position in the arrays; the forming candle has index `closedCount`.
 */
export class CandleSeries {
  t: number[] = [];
  o: number[] = [];
  h: number[] = [];
  l: number[] = [];
  c: number[] = [];
  forming: Candle | null = null;
  hasMore = false;

  get closedCount(): number {
    return this.t.length;
  }

  get count(): number {
    return this.t.length + (this.forming ? 1 : 0);
  }

  /** Index of the last drawn candle (the forming one when there is one), or -1. */
  lastIndex(): number {
    return this.count - 1;
  }

  /** The candle at logical index `i` as a fresh object. */
  candleAt(i: number): Candle {
    if (i === this.t.length && this.forming) return { ...this.forming };
    return { t: this.t[i]!, o: this.o[i]!, h: this.h[i]!, l: this.l[i]!, c: this.c[i]! };
  }

  timeAt(i: number): number {
    return i === this.t.length && this.forming ? this.forming.t : this.t[i]!;
  }

  closeAt(i: number): number {
    return i === this.t.length && this.forming ? this.forming.c : this.c[i]!;
  }

  /** All candles, forming last. */
  toArray(): Candle[] {
    const out: Candle[] = [];
    for (let i = 0; i < this.count; i++) out.push(this.candleAt(i));
    return out;
  }

  /** Replace everything. Invalid rows are dropped (one warning); this never throws. */
  setData(closed: readonly Candle[], forming: Candle | null, hasMore: boolean): void {
    this.t = [];
    this.o = [];
    this.h = [];
    this.l = [];
    this.c = [];
    let dropped = 0;
    let prevT = -Infinity;
    for (const k of closed) {
      if (!isValid(k) || k.t <= prevT) {
        dropped++;
        continue;
      }
      this.push(k);
      prevT = k.t;
    }
    if (forming && (!isValid(forming) || forming.t <= prevT)) {
      dropped++;
      forming = null;
    }
    this.forming = forming ? { t: forming.t, o: forming.o, h: forming.h, l: forming.l, c: forming.c } : null;
    this.hasMore = hasMore;
    if (this.t.length > MAX_CLOSED) {
      this.dropOldest(this.t.length - MAX_CLOSED);
      this.hasMore = false;
    }
    if (dropped > 0) warn(`dropped ${dropped} invalid candle(s)`);
  }

  /** Add older candles (all with t below the current oldest). Returns how many were added. */
  prependData(older: readonly Candle[], hasMore: boolean): number {
    const oldest = this.count > 0 ? this.timeAt(0) : Infinity;
    const keep: Candle[] = [];
    let dropped = 0;
    let prevT = -Infinity;
    for (const k of older) {
      if (!isValid(k) || k.t >= oldest || k.t <= prevT) {
        dropped++;
        continue;
      }
      keep.push(k);
      prevT = k.t;
    }
    if (dropped > 0) warn(`dropped ${dropped} invalid older candle(s)`);
    this.hasMore = hasMore;
    let room = MAX_CLOSED - this.t.length;
    if (room < 0) room = 0;
    let added = keep;
    if (added.length > room) {
      added = added.slice(added.length - room); // keep the newest of the older ones
      this.hasMore = false;
    }
    if (added.length === 0) return 0;
    this.t = added.map((k) => k.t).concat(this.t);
    this.o = added.map((k) => k.o).concat(this.o);
    this.h = added.map((k) => k.h).concat(this.h);
    this.l = added.map((k) => k.l).concat(this.l);
    this.c = added.map((k) => k.c).concat(this.c);
    return added.length;
  }

  /** Overwrite closed candles with the same t. Unknown t are ignored. Returns how many changed. */
  replaceClosed(candles: readonly Candle[]): number {
    let changed = 0;
    for (const k of candles) {
      if (!isValid(k)) continue;
      const i = this.closedIndexOf(k.t);
      if (i < 0) continue;
      this.o[i] = k.o;
      this.h[i] = k.h;
      this.l[i] = k.l;
      this.c[i] = k.c;
      changed++;
    }
    return changed;
  }

  /** The exact rules of the design doc, section 6.6. */
  applyTick(price: number, time: number, intervalMs: number, offsetMs: number): TickResult {
    if (!Number.isFinite(price) || price <= 0) return { kind: 'ignored' };
    const b = bucketStart(time, intervalMs, offsetMs);
    const f = this.forming;
    if (f === null) {
      const lastClosed = this.t.length > 0 ? this.t[this.t.length - 1]! : -Infinity;
      if (b <= lastClosed) return { kind: 'ignored' };
      this.forming = { t: b, o: price, h: price, l: price, c: price };
      return { kind: 'started' };
    }
    if (b > f.t) {
      const closed: Candle = { t: f.t, o: f.o, h: f.h, l: f.l, c: f.c };
      this.push(closed);
      this.forming = { t: b, o: price, h: price, l: price, c: price };
      const over = this.t.length - MAX_CLOSED;
      const shifted = over > 0 ? this.dropOldest(over) : 0;
      if (shifted > 0) this.hasMore = false;
      return { kind: 'closed', closed, shifted };
    }
    if (b === f.t) {
      if (price > f.h) f.h = price;
      if (price < f.l) f.l = price;
      f.c = price;
      return { kind: 'updated' };
    }
    return { kind: 'ignored' };
  }

  /** Lowest low and highest high over logical indices [from, to] (clamped), or null when empty. */
  visibleExtremes(from: number, to: number): { min: number; max: number } | null {
    const a = Math.max(0, Math.floor(from));
    const z = Math.min(this.lastIndex(), Math.ceil(to));
    if (a > z) return null;
    let min = Infinity;
    let max = -Infinity;
    const n = this.t.length;
    for (let i = a; i <= z; i++) {
      const lo = i === n && this.forming ? this.forming.l : this.l[i]!;
      const hi = i === n && this.forming ? this.forming.h : this.h[i]!;
      if (lo < min) min = lo;
      if (hi > max) max = hi;
    }
    return { min, max };
  }

  /** Index of the candle whose slot contains `time` (the last candle with t <= time), or -1. */
  indexAtTime(time: number): number {
    if (this.count === 0 || time < this.timeAt(0)) return -1;
    let lo = 0;
    let hi = this.count - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (this.timeAt(mid) <= time) lo = mid;
      else hi = mid - 1;
    }
    return lo;
  }

  private closedIndexOf(time: number): number {
    let lo = 0;
    let hi = this.t.length - 1;
    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const v = this.t[mid]!;
      if (v === time) return mid;
      if (v < time) lo = mid + 1;
      else hi = mid - 1;
    }
    return -1;
  }

  private push(k: Candle): void {
    this.t.push(k.t);
    this.o.push(k.o);
    this.h.push(k.h);
    this.l.push(k.l);
    this.c.push(k.c);
  }

  private dropOldest(n: number): number {
    this.t.splice(0, n);
    this.o.splice(0, n);
    this.h.splice(0, n);
    this.l.splice(0, n);
    this.c.splice(0, n);
    return n;
  }
}
