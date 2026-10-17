import { changeParts } from '../core/format.ts';
import type { Candle, ChartLabels, ChartTheme } from '../core/types.ts';

export interface LegendInput {
  candle: Candle | null;
  /** Tooltips of the markers on that candle, one line each. */
  notes: readonly string[];
  /** Shown under the values, for example "Heikin-Ashi (smoothed)". */
  caption: string | null;
  /** One readout per indicator at that candle, each in its own colour. */
  indicators: readonly { text: string; color: string }[];
}

/**
 * The DOM legend, top-left over the plot: `O 231.80  H 233.10  L 230.45  C 232.60  ▲ +0.80 (+0.35%)`.
 * Real DOM so a screen reader can read it. It never takes pointer events.
 */
export class Legend {
  readonly el: HTMLDivElement;
  private line: HTMLDivElement;
  private extra: HTMLDivElement;
  private readings: HTMLDivElement;

  constructor(doc: Document, theme: ChartTheme) {
    this.el = doc.createElement('div');
    this.line = doc.createElement('div');
    this.extra = doc.createElement('div');
    this.readings = doc.createElement('div');
    this.line.style.cssText = 'display:flex;flex-wrap:wrap;column-gap:12px';
    this.readings.style.cssText = 'display:flex;flex-wrap:wrap;column-gap:12px';
    this.el.append(this.line, this.readings, this.extra);
    this.el.setAttribute('aria-live', 'off');
    this.applyTheme(theme);
  }

  applyTheme(theme: ChartTheme): void {
    const s = this.el.style;
    s.position = 'absolute';
    s.left = '8px';
    s.right = '64px';
    s.top = '6px';
    s.pointerEvents = 'none';
    s.fontFamily = theme.fontFamily;
    s.fontSize = `${theme.fontSize}px`;
    s.lineHeight = '1.35';
    s.color = theme.text;
    s.whiteSpace = 'pre';
    s.userSelect = 'none';
  }

  update(input: LegendInput, labels: ChartLabels, theme: ChartTheme, decimals: number, fmt: (v: number) => string, locale: string): void {
    const k = input.candle;
    this.line.textContent = '';
    this.extra.textContent = '';
    this.readings.textContent = '';
    if (!k) return;
    const parts: [string, number][] = [
      [labels.open, k.o],
      [labels.high, k.h],
      [labels.low, k.l],
      [labels.close, k.c],
    ];
    const doc = this.el.ownerDocument;
    for (const [name, value] of parts) {
      const span = doc.createElement('span');
      span.textContent = `${name} ${fmt(value)}`;
      this.line.append(span);
    }
    const ch = changeParts(k.o, k.c, decimals, locale);
    const change = doc.createElement('span');
    change.textContent = `${ch.arrow} ${ch.amount} (${ch.percent})`.trim();
    change.style.color = ch.direction > 0 ? theme.up : ch.direction < 0 ? theme.down : theme.textMuted;
    this.line.append(change);
    for (const r of input.indicators) {
      const span = doc.createElement('span');
      span.textContent = r.text;
      span.style.color = r.color;
      this.readings.append(span);
    }
    const lines = input.caption ? [input.caption, ...input.notes] : [...input.notes];
    this.extra.textContent = lines.join('\n');
    this.extra.style.color = theme.textMuted;
  }
}
