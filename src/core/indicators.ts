import type { IndicatorSpec } from './types.ts';

/** One line of numbers aligned to the candles (closed ones, then the forming one); null while warming up. */
export type Values = (number | null)[];

/**
 * An indicator's calculation. `computeFrom(closes, from)` keeps every value below index `from` and
 * recomputes the rest, so a full calculation is `from = 0` and one live tick costs one step.
 */
export interface Calc {
  computeFrom(closes: readonly number[], from: number): void;
  /** Named output lines, for example `{ upper, mid, lower }`. */
  lines: Record<string, Values>;
}

function cut(values: Values, n: number): void {
  if (values.length > n) values.length = n;
}

function whole(n: number): number {
  return Math.max(1, Math.floor(Number.isFinite(n) ? n : 1));
}

function windowMean(x: readonly (number | null)[], end: number, period: number): number {
  let sum = 0;
  for (let j = end - period + 1; j <= end; j++) sum += x[j]!;
  return sum / period;
}

function firstValue(x: readonly (number | null)[]): number {
  for (let i = 0; i < x.length; i++) if (x[i] !== null) return i;
  return -1;
}

export class Sma implements Calc {
  readonly values: Values = [];
  readonly lines: Record<string, Values> = { main: this.values };
  private period: number;

  constructor(period: number) {
    this.period = whole(period);
  }

  computeFrom(closes: readonly number[], from: number): void {
    cut(this.values, from);
    for (let i = this.values.length; i < closes.length; i++) {
      this.values.push(i < this.period - 1 ? null : windowMean(closes, i, this.period));
    }
  }
}

/** Exponential average of any line that starts with nulls (closes, or MACD for its signal). Seeded with the SMA of the first `period` values. */
export class Ema implements Calc {
  readonly values: Values = [];
  readonly lines: Record<string, Values> = { main: this.values };
  private period: number;
  private k: number;

  constructor(period: number) {
    this.period = whole(period);
    this.k = 2 / (this.period + 1);
  }

  computeFrom(input: readonly (number | null)[], from: number): void {
    cut(this.values, from);
    const start = firstValue(input);
    for (let i = this.values.length; i < input.length; i++) {
      if (start < 0 || i < start + this.period - 1) this.values.push(null);
      else if (i === start + this.period - 1) this.values.push(windowMean(input, i, this.period));
      else {
        const prev = this.values[i - 1]!;
        this.values.push(prev + this.k * (input[i]! - prev));
      }
    }
  }
}

export class Bollinger implements Calc {
  readonly mid: Values = [];
  readonly upper: Values = [];
  readonly lower: Values = [];
  readonly lines: Record<string, Values> = { mid: this.mid, upper: this.upper, lower: this.lower };
  private period: number;
  private width: number;

  constructor(period: number, stdDev: number) {
    this.period = whole(period);
    this.width = Number.isFinite(stdDev) ? stdDev : 2;
  }

  computeFrom(closes: readonly number[], from: number): void {
    for (const v of [this.mid, this.upper, this.lower]) cut(v, from);
    for (let i = this.mid.length; i < closes.length; i++) {
      if (i < this.period - 1) {
        this.mid.push(null);
        this.upper.push(null);
        this.lower.push(null);
        continue;
      }
      const mean = windowMean(closes, i, this.period);
      let sq = 0;
      for (let j = i - this.period + 1; j <= i; j++) sq += (closes[j]! - mean) ** 2;
      const band = this.width * Math.sqrt(sq / this.period); // population deviation of the same window
      this.mid.push(mean);
      this.upper.push(mean + band);
      this.lower.push(mean - band);
    }
  }
}

/** Wilder's RSI: the first average is a plain mean of `period` changes, then each step keeps (period - 1) / period of the last. */
export class Rsi implements Calc {
  readonly values: Values = [];
  readonly lines: Record<string, Values> = { rsi: this.values };
  private gain: Values = [];
  private loss: Values = [];
  private period: number;

  constructor(period: number) {
    this.period = whole(period);
  }

  computeFrom(closes: readonly number[], from: number): void {
    for (const v of [this.values, this.gain, this.loss]) cut(v, from);
    const p = this.period;
    for (let i = this.values.length; i < closes.length; i++) {
      if (i < p) {
        this.values.push(null);
        this.gain.push(null);
        this.loss.push(null);
        continue;
      }
      let g: number;
      let l: number;
      if (i === p) {
        g = 0;
        l = 0;
        for (let j = 1; j <= p; j++) {
          const d = closes[j]! - closes[j - 1]!;
          if (d > 0) g += d;
          else l -= d;
        }
        g /= p;
        l /= p;
      } else {
        const d = closes[i]! - closes[i - 1]!;
        g = (this.gain[i - 1]! * (p - 1) + (d > 0 ? d : 0)) / p;
        l = (this.loss[i - 1]! * (p - 1) + (d < 0 ? -d : 0)) / p;
      }
      this.gain.push(g);
      this.loss.push(l);
      this.values.push(l === 0 ? (g === 0 ? 50 : 100) : 100 - 100 / (1 + g / l));
    }
  }
}

export class Macd implements Calc {
  readonly macd: Values = [];
  readonly hist: Values = [];
  readonly lines: Record<string, Values>;
  private fast: Ema;
  private slow: Ema;
  private signal: Ema;

  constructor(fast: number, slow: number, signal: number) {
    this.fast = new Ema(fast);
    this.slow = new Ema(slow);
    this.signal = new Ema(signal);
    this.lines = { macd: this.macd, signal: this.signal.values, hist: this.hist };
  }

  computeFrom(closes: readonly number[], from: number): void {
    this.fast.computeFrom(closes, from);
    this.slow.computeFrom(closes, from);
    cut(this.macd, from);
    for (let i = this.macd.length; i < closes.length; i++) {
      const f = this.fast.values[i];
      const s = this.slow.values[i];
      this.macd.push(f !== null && f !== undefined && s !== null && s !== undefined ? f - s : null);
    }
    this.signal.computeFrom(this.macd, from);
    cut(this.hist, from);
    for (let i = this.hist.length; i < closes.length; i++) {
      const m = this.macd[i];
      const g = this.signal.values[i];
      this.hist.push(m !== null && m !== undefined && g !== null && g !== undefined ? m - g : null);
    }
  }
}

export function makeCalc(spec: IndicatorSpec): Calc {
  switch (spec.type) {
    case 'sma':
      return new Sma(spec.period);
    case 'ema':
      return new Ema(spec.period);
    case 'bollinger':
      return new Bollinger(spec.period, spec.stdDev);
    case 'rsi':
      return new Rsi(spec.period);
    case 'macd':
      return new Macd(spec.fast, spec.slow, spec.signal);
  }
}

/** Own sub pane under the price (RSI, MACD), or drawn over the candles. */
export function isSubPane(spec: IndicatorSpec): boolean {
  return spec.type === 'rsi' || spec.type === 'macd';
}

/** `SMA 20`, `BB 20 2`, `MACD 12 26 9`: the name drawn on the chart and in the legend. */
export function indicatorTitle(spec: IndicatorSpec): string {
  switch (spec.type) {
    case 'sma':
      return `SMA ${spec.period}`;
    case 'ema':
      return `EMA ${spec.period}`;
    case 'bollinger':
      return `BB ${spec.period} ${spec.stdDev}`;
    case 'rsi':
      return `RSI ${spec.period}`;
    case 'macd':
      return `MACD ${spec.fast} ${spec.slow} ${spec.signal}`;
  }
}
