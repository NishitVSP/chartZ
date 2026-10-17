import type { Candle } from './types.ts';

/** Heikin-Ashi smoothed candles. The input is not changed. */
export function heikinAshi(candles: readonly Candle[]): Candle[] {
  const out: Candle[] = [];
  let prevO = 0;
  let prevC = 0;
  for (let i = 0; i < candles.length; i++) {
    const k = candles[i]!;
    const c = (k.o + k.h + k.l + k.c) / 4;
    const o = i === 0 ? (k.o + k.c) / 2 : (prevO + prevC) / 2;
    out.push({ t: k.t, o, h: Math.max(k.h, o, c), l: Math.min(k.l, o, c), c });
    prevO = o;
    prevC = c;
  }
  return out;
}
