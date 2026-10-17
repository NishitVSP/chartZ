import type { CandleSeries, TickResult } from './series.ts';
import type { Calc } from './indicators.ts';
import { isSubPane, makeCalc } from './indicators.ts';
import type { IndicatorSpec } from './types.ts';

export const MAX_INDICATORS = 8;

export interface IndicatorEntry {
  spec: IndicatorSpec;
  calc: Calc;
  /** The numbers that decide the result (everything but the colours). A changed key rebuilds the calculation. */
  key: string;
}

const keyOf = (spec: IndicatorSpec): string => JSON.stringify({ ...spec, color: undefined, signalColor: undefined });

/**
 * The indicators on a chart and the closes they read (every loaded candle, the forming one included, so
 * they move live). `setSpecs` diffs by id: an unchanged indicator keeps its state.
 */
export class IndicatorSet {
  entries: IndicatorEntry[] = [];
  private closes: number[] = [];

  get subCount(): number {
    let n = 0;
    for (const e of this.entries) if (isSubPane(e.spec)) n++;
    return n;
  }

  main(): IndicatorEntry[] {
    return this.entries.filter((e) => !isSubPane(e.spec));
  }

  subs(): IndicatorEntry[] {
    return this.entries.filter((e) => isSubPane(e.spec));
  }

  setSpecs(specs: readonly IndicatorSpec[], series: CandleSeries): void {
    const old = new Map(this.entries.map((e) => [e.spec.id, e]));
    const next: IndicatorEntry[] = [];
    const seen = new Set<string>();
    for (const spec of specs) {
      if (seen.has(spec.id) || next.length >= MAX_INDICATORS) continue;
      seen.add(spec.id);
      const key = keyOf(spec);
      const kept = old.get(spec.id);
      next.push(kept && kept.key === key ? { ...kept, spec } : { spec, key, calc: makeCalc(spec) });
    }
    const fresh = next.filter((e) => !this.entries.some((o) => o.calc === e.calc));
    this.entries = next;
    if (fresh.length > 0) {
      this.loadCloses(series);
      for (const e of fresh) e.calc.computeFrom(this.closes, 0);
    }
  }

  /** The candles changed (setData, prepend, replaceClosed): calculate everything again. */
  rebuild(series: CandleSeries): void {
    if (this.entries.length === 0) return;
    this.loadCloses(series);
    for (const e of this.entries) e.calc.computeFrom(this.closes, 0);
  }

  /** After `series.applyTick`: only the last value moves (or one is added when a slot closes). */
  onTick(series: CandleSeries, result: TickResult): void {
    if (this.entries.length === 0 || result.kind === 'ignored') return;
    const n = series.count;
    if ((result.kind === 'closed' && result.shifted > 0) || this.closes.length < n - 1 || this.closes.length > n) {
      this.rebuild(series);
      return;
    }
    this.closes[n - 1] = series.closeAt(n - 1);
    for (const e of this.entries) e.calc.computeFrom(this.closes, n - 1);
  }

  private loadCloses(series: CandleSeries): void {
    this.closes = [];
    for (let i = 0; i < series.count; i++) this.closes.push(series.closeAt(i));
  }
}
