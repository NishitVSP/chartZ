import { INTERVAL_MS, clockParts, monthName } from './time.ts';

export const MIN_LABEL_GAP = 72;

export interface LabelBar {
  t: number;
  x: number;
}
export interface TimeLabel {
  x: number;
  text: string;
  weight: number;
}

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

/**
 * Which bars get a time label, and the text. `bars` are the visible bars left to right; `prevT` is the
 * slot start of the bar just before the first one (or null). Weights: 5 year, 4 month, 3 date,
 * 2 hour (intraday), 1 anything else. Placed greedily from the heaviest, no two closer than 72 px.
 */
export function pickTimeLabels(
  bars: readonly LabelBar[],
  prevT: number | null,
  intervalMs: number,
  offsetMs: number,
  minGap: number = MIN_LABEL_GAP,
): TimeLabel[] {
  const intraday = intervalMs < INTERVAL_MS['1D'];
  const all: TimeLabel[] = [];
  let prev = prevT === null ? null : clockParts(prevT, offsetMs);
  for (const bar of bars) {
    const p = clockParts(bar.t, offsetMs);
    let weight = 1;
    let text = `${two(p.hour)}:${two(p.minute)}`;
    if (prev === null) {
      weight = 3;
      text = `${p.day} ${monthName(p.month)}`;
    } else if (p.year !== prev.year) {
      weight = 5;
      text = String(p.year);
    } else if (p.month !== prev.month) {
      weight = 4;
      text = monthName(p.month);
    } else if (p.day !== prev.day) {
      weight = 3;
      text = `${p.day} ${monthName(p.month)}`;
    } else if (intraday && p.hour !== prev.hour) {
      weight = 2;
      text = `${two(p.hour)}:00`;
    }
    all.push({ x: bar.x, text, weight });
    prev = p;
  }
  const placed: TimeLabel[] = [];
  for (let w = 5; w >= 1; w--) {
    for (const label of all) {
      if (label.weight !== w) continue;
      let clear = true;
      for (const q of placed) {
        if (Math.abs(q.x - label.x) < minGap) {
          clear = false;
          break;
        }
      }
      if (clear) placed.push(label);
    }
  }
  return placed.sort((a, b) => a.x - b.x);
}
