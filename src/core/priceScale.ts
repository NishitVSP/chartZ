import type { PriceLine } from './types.ts';

/** Rounds a raw step up to 1, 2, 2.5 or 5 × 10^n, and never below minMove. */
export function niceStep(raw: number, minMove: number): number {
  const exp = Math.floor(Math.log10(raw));
  const base = 10 ** exp;
  const m = raw / base;
  const nice = m <= 1 ? 1 : m <= 2 ? 2 : m <= 2.5 ? 2.5 : m <= 5 ? 5 : 10;
  return Math.max(nice * base, minMove);
}

export interface PriceRange {
  min: number;
  max: number;
}

/**
 * The auto range: the visible candles (and main-pane indicator values), plus the price lines that lie
 * within half a span of them, padded by 8 % top and bottom. A far stop loss must not squash the candles.
 */
export function autoRange(
  bars: PriceRange,
  extraValues: readonly number[],
  lines: readonly PriceLine[],
  minMove: number,
): PriceRange {
  let min = bars.min;
  let max = bars.max;
  for (const v of extraValues) {
    if (Number.isFinite(v)) {
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }
  const span = max - min;
  const lo = min - 0.5 * span;
  const hi = max + 0.5 * span;
  for (const line of lines) {
    if (line.price >= lo && line.price <= hi) {
      if (line.price < min) min = line.price;
      if (line.price > max) max = line.price;
    }
  }
  if (max === min) {
    const pad = Math.max(Math.abs(max) * 0.001, 10 * minMove);
    return { min: min - pad, max: max + pad };
  }
  const pad = (max - min) * 0.08;
  return { min: min - pad, max: max + pad };
}

/** `above` / `below` when a price lies outside the shown range (its tag is pinned to the edge). */
export function pinSide(price: number, range: PriceRange): 'above' | 'below' | null {
  if (price > range.max) return 'above';
  if (price < range.min) return 'below';
  return null;
}

/** Axis label prices: every multiple of the nice step inside [min, max]. */
export function axisTicks(range: PriceRange, paneHeight: number, minMove: number): number[] {
  const target = Math.max(2, Math.floor(paneHeight / 40));
  const span = range.max - range.min;
  if (!(span > 0)) return [];
  const step = niceStep(span / target, minMove);
  const out: number[] = [];
  const first = Math.ceil(range.min / step - 1e-9);
  for (let k = first; k * step <= range.max + step * 1e-9; k++) {
    // Round away binary noise (0.1 * 3) so labels are exact multiples of the step.
    out.push(Math.round(k * step * 1e8) / 1e8);
    if (out.length > 200) break;
  }
  return out;
}

/** The vertical model of one pane. */
export class PriceScale {
  top = 0;
  height = 1;
  min = 0;
  max = 1;
  manual = false;

  setPane(top: number, height: number): void {
    this.top = top;
    this.height = Math.max(1, height);
  }

  setRange(range: PriceRange): void {
    this.min = range.min;
    this.max = range.max;
  }

  y(price: number): number {
    return this.top + ((this.max - price) / (this.max - this.min)) * this.height;
  }

  priceAt(y: number): number {
    return this.max - ((y - this.top) / this.height) * (this.max - this.min);
  }

  /** Dragging the axis by `dyPx` scales around the centre. Manual mode then sticks until `resetAuto`. */
  scaleBy(dyPx: number): void {
    const factor = Math.exp(dyPx * 0.005);
    const centre = (this.max + this.min) / 2;
    const half = ((this.max - this.min) / 2) * factor;
    this.min = centre - half;
    this.max = centre + half;
    this.manual = true;
  }

  resetAuto(): void {
    this.manual = false;
  }
}
