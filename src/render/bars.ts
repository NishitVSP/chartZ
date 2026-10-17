import { heikinAshi } from '../core/heikinAshi.ts';
import type { CandleSeries } from '../core/series.ts';
import type { Candle } from '../core/types.ts';
import type { BarSource, Ohlc } from './frame.ts';

/** Plain candles: the series arrays, with the forming candle's close replaced by its tweened value. */
export class SeriesBars implements BarSource {
  series: CandleSeries;
  /** The close to draw for the forming candle (it moves toward the real close over 180 ms). */
  drawnClose: number | null = null;

  constructor(series: CandleSeries) {
    this.series = series;
  }

  at(i: number, out: Ohlc): void {
    const s = this.series;
    if (i === s.t.length && s.forming) {
      const f = s.forming;
      out.o = f.o;
      out.h = f.h;
      out.l = f.l;
      out.c = this.drawnClose ?? f.c;
      return;
    }
    out.o = s.o[i]!;
    out.h = s.h[i]!;
    out.l = s.l[i]!;
    out.c = s.c[i]!;
  }
}

/** Heikin-Ashi candles, rebuilt when the data changes; the forming one is recomputed from the last closed one. */
export class HeikinBars implements BarSource {
  series: CandleSeries;
  private ha: Candle[] = [];
  private formingHa: Candle | null = null;

  constructor(series: CandleSeries) {
    this.series = series;
  }

  /** Call after the closed data changed (setData, prepend, replace, a slot closing). */
  rebuild(): void {
    const s = this.series;
    const all: Candle[] = [];
    for (let i = 0; i < s.t.length; i++) all.push({ t: s.t[i]!, o: s.o[i]!, h: s.h[i]!, l: s.l[i]!, c: s.c[i]! });
    this.ha = heikinAshi(all);
    this.refreshForming();
  }

  /** Call after every tick: only the forming candle moves. */
  refreshForming(): void {
    const f = this.series.forming;
    if (!f) {
      this.formingHa = null;
      return;
    }
    const prev = this.ha[this.ha.length - 1];
    const c = (f.o + f.h + f.l + f.c) / 4;
    const o = prev ? (prev.o + prev.c) / 2 : (f.o + f.c) / 2;
    this.formingHa = { t: f.t, o, h: Math.max(f.h, o, c), l: Math.min(f.l, o, c), c };
  }

  at(i: number, out: Ohlc): void {
    const k = i === this.ha.length && this.formingHa ? this.formingHa : this.ha[i]!;
    out.o = k.o;
    out.h = k.h;
    out.l = k.l;
    out.c = k.c;
  }
}
