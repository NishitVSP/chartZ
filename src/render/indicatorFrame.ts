import { axisTicks } from '../core/priceScale.ts';
import type { PriceRange } from '../core/priceScale.ts';
import type { IndicatorEntry } from '../core/indicatorSet.ts';
import type { Values } from '../core/indicators.ts';
import type { Layout } from './frame.ts';

/** Space kept above and below the drawing inside a sub pane. */
export const SUB_PAD = 6;
export const RSI_GUIDES = [30, 70];

/** A sub pane (RSI, MACD) with the value range it shows this frame. */
export interface SubPane {
  entry: IndicatorEntry;
  top: number;
  height: number;
  min: number;
  max: number;
}

export function subY(p: SubPane, v: number): number {
  return p.top + SUB_PAD + ((p.max - v) / (p.max - p.min)) * Math.max(1, p.height - 2 * SUB_PAD);
}

export function subValueAt(p: SubPane, y: number): number {
  return p.max - ((y - p.top - SUB_PAD) / Math.max(1, p.height - 2 * SUB_PAD)) * (p.max - p.min);
}

function scan(lists: readonly Values[], from: number, to: number, into: PriceRange): void {
  for (const values of lists) {
    for (let i = from; i <= to; i++) {
      const v = values[i];
      if (v === null || v === undefined) continue;
      if (v < into.min) into.min = v;
      if (v > into.max) into.max = v;
    }
  }
}

/** Lowest and highest indicator value drawn over the candles in [from, to], or null when none. */
export function mainExtremes(entries: readonly IndicatorEntry[], from: number, to: number): PriceRange | null {
  const out = { min: Infinity, max: -Infinity };
  for (const e of entries) {
    const l = e.calc.lines;
    scan(e.spec.type === 'bollinger' ? [l.upper!, l.lower!] : [l.main!], from, to, out);
  }
  return out.min <= out.max ? out : null;
}

/** The sub panes of this frame, in the order they were asked for. RSI is always 0 to 100; MACD fits what is visible. */
export function buildSubPanes(entries: readonly IndicatorEntry[], layout: Layout, from: number, to: number): SubPane[] {
  const panes: SubPane[] = [];
  entries.forEach((entry, i) => {
    const slot = layout.subs[i];
    if (!slot) return;
    let min = 0;
    let max = 100;
    if (entry.spec.type === 'macd') {
      const l = entry.calc.lines;
      const r = { min: 0, max: 0 }; // zero is always in view: the bars grow from it
      scan([l.macd!, l.signal!, l.hist!], from, to, r);
      const pad = (r.max - r.min || 1) * 0.08;
      min = r.min - pad;
      max = r.max + pad;
    }
    panes.push({ entry, top: slot.top, height: slot.height, min, max });
  });
  return panes;
}

/** Price-axis labels for a sub pane: 30 and 70 for RSI, a few round numbers for MACD. */
export function subTicks(p: SubPane, decimals: number): number[] {
  if (p.entry.spec.type === 'rsi') return RSI_GUIDES;
  return axisTicks({ min: p.min, max: p.max }, p.height, 10 ** -(decimals + 2)).map((v) => v + 0); // + 0: no "-0.00" label
}
