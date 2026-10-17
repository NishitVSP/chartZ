import type { IndicatorEntry } from '../core/indicatorSet.ts';
import { indicatorTitle } from '../core/indicators.ts';

type Reading = { text: string; color: string };

/** `SMA 20 231.45` for each indicator at candle `i`, in the indicator's colour; `–` while it is still warming up. */
export function indicatorReadings(entries: readonly IndicatorEntry[], i: number, fmt: (v: number) => string): Reading[] {
  const out: Reading[] = [];
  const at = (values: readonly (number | null)[] | undefined): string => {
    const v = values?.[i];
    return v === null || v === undefined ? '–' : fmt(v);
  };
  for (const e of entries) {
    const l = e.calc.lines;
    const name = indicatorTitle(e.spec);
    switch (e.spec.type) {
      case 'bollinger':
        out.push({ text: `${name} ${at(l.lower)} ${at(l.mid)} ${at(l.upper)}`, color: e.spec.color });
        break;
      case 'macd':
        out.push({ text: `MACD ${at(l.macd)} sig ${at(l.signal)}`, color: e.spec.color });
        break;
      case 'rsi':
        out.push({ text: `${name} ${at(l.rsi) === '–' ? '–' : (l.rsi![i] as number).toFixed(1)}`, color: e.spec.color });
        break;
      default:
        out.push({ text: `${name} ${at(l.main)}`, color: e.spec.color });
    }
  }
  return out;
}

