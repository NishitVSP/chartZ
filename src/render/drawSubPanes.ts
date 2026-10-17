import { priceFormatter } from '../core/format.ts';
import { indicatorTitle } from '../core/indicators.ts';
import { bodyWidth } from './drawCandles.ts';
import { tracePath } from './drawIndicators.ts';
import type { Ctx, Frame } from './frame.ts';
import { TAG_PAD_X } from './frame.ts';
import type { SubPane } from './indicatorFrame.ts';
import { RSI_GUIDES, subTicks, subY } from './indicatorFrame.ts';

/** Bars of the MACD histogram are lighter than the lines drawn over them. */
const HIST_ALPHA = 0.55;

function drawRsi(ctx: Ctx, f: Frame, p: SubPane, from: number, to: number): void {
  const { layout } = f;
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.setLineDash([3, 3]);
  for (const g of RSI_GUIDES) {
    const y = Math.round(subY(p, g)) + 0.5;
    ctx.moveTo(layout.plotLeft, y);
    ctx.lineTo(layout.plotRight, y);
  }
  ctx.strokeStyle = f.theme.textMuted;
  ctx.globalAlpha = 0.5;
  ctx.stroke();
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = p.entry.spec.color;
  tracePath(ctx, f, p.entry.calc.lines.rsi!, from, to, (v) => subY(p, v));
  ctx.stroke();
}

function drawMacd(ctx: Ctx, f: Frame, p: SubPane, from: number, to: number): void {
  const spec = p.entry.spec;
  if (spec.type !== 'macd') return;
  const l = p.entry.calc.lines;
  const zero = Math.round(subY(p, 0));
  const bw = bodyWidth(f.vp.barSpacing);
  const half = (bw - 1) / 2;
  ctx.globalAlpha = HIST_ALPHA;
  for (const up of [true, false]) {
    ctx.beginPath();
    for (let i = from; i <= to; i++) {
      const h = l.hist![i];
      if (h === null || h === undefined || h >= 0 !== up) continue;
      const y = Math.round(subY(p, h));
      ctx.rect(Math.round(f.vp.x(i)) - half, Math.min(y, zero), bw, Math.max(1, Math.abs(y - zero)));
    }
    ctx.fillStyle = up ? f.theme.up : f.theme.down;
    ctx.fill();
  }
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.moveTo(f.layout.plotLeft, zero + 0.5);
  ctx.lineTo(f.layout.plotRight, zero + 0.5);
  ctx.strokeStyle = f.theme.grid;
  ctx.stroke();
  ctx.lineWidth = 1.5;
  for (const [values, color] of [
    [l.macd!, spec.color],
    [l.signal!, spec.signalColor],
  ] as const) {
    ctx.strokeStyle = color;
    tracePath(ctx, f, values, from, to, (v) => subY(p, v));
    ctx.stroke();
  }
}

/** RSI and MACD, each in its own pane under the price: a rule on top, the name, the drawing, axis labels. */
export function drawSubPanes(ctx: Ctx, f: Frame): void {
  const r = f.vp.visibleRange();
  const { layout, theme } = f;
  for (const p of f.subs) {
    ctx.beginPath();
    ctx.lineWidth = 1;
    ctx.moveTo(0, p.top + 0.5);
    ctx.lineTo(layout.width, p.top + 0.5);
    ctx.strokeStyle = theme.grid;
    ctx.stroke();
    if (r) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(layout.plotLeft, p.top + 1, layout.plotRight - layout.plotLeft, p.height - 1);
      ctx.clip();
      const from = Math.max(0, r.from - 1);
      const to = Math.min(f.series.lastIndex(), r.to + 1);
      if (p.entry.spec.type === 'rsi') drawRsi(ctx, f, p, from, to);
      else drawMacd(ctx, f, p, from, to);
      ctx.restore();
    }
    ctx.font = f.font;
    ctx.fillStyle = theme.textMuted;
    ctx.textBaseline = 'top';
    ctx.textAlign = 'left';
    ctx.fillText(indicatorTitle(p.entry.spec), 8, p.top + 4);
    ctx.fillStyle = theme.text;
    ctx.textBaseline = 'middle';
    const fmt = p.entry.spec.type === 'rsi' ? priceFormatter(0, 'en-IN') : f.fmt;
    for (const v of subTicks(p, 2)) {
      const y = subY(p, v);
      if (y < p.top + 8 || y > p.top + p.height - 8) continue;
      ctx.fillText(fmt(v), layout.plotRight + TAG_PAD_X, Math.round(y));
    }
  }
}
