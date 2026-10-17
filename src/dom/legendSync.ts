import { priceFormatter } from '../core/format.ts';
import type { Candle } from '../core/types.ts';
import type { ChartState } from '../chartState.ts';
import { indicatorReadings } from './indicatorReadings.ts';
import type { Legend } from './legend.ts';

/** The candle under the crosshair, or null when the crosshair is hidden. */
export function crosshairCandle(s: ChartState): Candle | null {
  const c = s.crosshair;
  if (!c || c.index < 0 || c.index > s.series.lastIndex()) return null;
  return s.series.candleAt(c.index);
}

/** Show the candle under the crosshair, or the newest candle when there is no crosshair. */
export function syncLegend(s: ChartState, legend: Legend): void {
  const o = s.options;
  let candle = crosshairCandle(s);
  let idx = s.crosshair ? s.crosshair.index : -1;
  if (!candle && s.series.count > 0) {
    idx = s.series.lastIndex();
    candle = s.series.candleAt(idx);
  }
  const notes: string[] = [];
  if (candle) {
    for (const m of s.markers) if (m.tooltip && s.series.indexAtTime(m.t) === idx) notes.push(m.tooltip);
  }
  const fmt = priceFormatter(o.priceDecimals, o.locale);
  legend.update(
    {
      candle,
      notes,
      caption: o.type === 'heikinAshi' ? o.labels.heikinAshi : null,
      indicators: candle ? indicatorReadings(s.indicators.entries, idx, fmt) : [],
    },
    o.labels,
    o.theme,
    o.priceDecimals,
    fmt,
    o.locale,
  );
}
