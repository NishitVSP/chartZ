const easeOutCubic = (x: number): number => 1 - (1 - x) ** 3;

/** A number that eases toward a target. `now` is any monotonic clock in ms. */
export class Tween {
  private from: number;
  private to: number;
  private start = 0;
  private dur = 0;

  constructor(value: number) {
    this.from = value;
    this.to = value;
  }

  get target(): number {
    return this.to;
  }

  /** Move toward `target`. With `duration` 0 (or reduced motion) it jumps. */
  set(target: number, now: number, duration: number): void {
    if (target === this.to) return;
    this.from = this.value(now);
    this.to = target;
    this.start = now;
    this.dur = duration;
  }

  jump(value: number): void {
    this.from = value;
    this.to = value;
    this.dur = 0;
  }

  value(now: number): number {
    if (this.dur <= 0) return this.to;
    const p = (now - this.start) / this.dur;
    if (p >= 1) return this.to;
    if (p <= 0) return this.from;
    return this.from + (this.to - this.from) * easeOutCubic(p);
  }

  active(now: number): boolean {
    return this.dur > 0 && now - this.start < this.dur;
  }
}
