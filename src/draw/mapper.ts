import type { CandleSeries } from '../core/series.ts';
import type { PriceScale } from '../core/priceScale.ts';
import type { Viewport } from '../core/viewport.ts';
import type { Point } from '../core/drawings.ts';

/** The plot area drawings live in (the main pane, without the axes). */
export interface Bounds {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

export interface MapperInput {
  series: CandleSeries;
  vp: Viewport;
  scale: PriceScale;
  intervalMs: number;
  bounds: Bounds;
}

/** Between points on the chart (time, price) and pixels. Candles take one slot each, so time maps through the candle index. */
export interface Mapper {
  bounds: Bounds;
  /** The (fractional) candle index of a time: inside a slot, in a gap between slots, before the first or after the last. */
  indexOfTime(t: number): number;
  timeOfIndex(i: number): number;
  px(p: Point): { x: number; y: number };
  /** The place under a pixel, snapped to the nearest candle. */
  point(x: number, y: number): Point;
  /** The candle index under a pixel, not snapped. */
  indexAtX(x: number): number;
  priceAtY(y: number): number;
}

export function makeMapper(m: MapperInput): Mapper {
  const { series, vp, scale, intervalMs, bounds } = m;
  const last = series.count - 1;

  const indexOfTime = (t: number): number => {
    if (last < 0) return 0;
    const i = series.indexAtTime(t);
    if (i < 0) return (t - series.timeAt(0)) / intervalMs;
    const frac = (t - series.timeAt(i)) / intervalMs;
    return i === last ? last + frac : i + Math.min(1, frac);
  };

  const timeOfIndex = (i: number): number => {
    if (last < 0) return Math.round(i) * intervalMs;
    if (i <= 0) return series.timeAt(0) + i * intervalMs;
    if (i >= last) return series.timeAt(last) + (i - last) * intervalMs;
    const lo = Math.floor(i);
    return series.timeAt(lo) + (i - lo) * intervalMs;
  };

  return {
    bounds,
    indexOfTime,
    timeOfIndex,
    px: (p) => ({ x: vp.x(indexOfTime(p.t)), y: scale.y(p.price) }),
    point: (x, y) => ({ t: timeOfIndex(Math.round(vp.indexAt(x))), price: scale.priceAt(y) }),
    indexAtX: (x) => vp.indexAt(x),
    priceAtY: (y) => scale.priceAt(y),
  };
}
