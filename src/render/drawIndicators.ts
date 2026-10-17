import type { Values } from '../core/indicators.ts';
import type { Ctx, Frame } from './frame.ts';

/** Joins the values over [from, to] with the pen lifted across nulls. The caller sets the style and strokes. */
export function tracePath(ctx: Ctx, f: Frame, values: Values, from: number, to: number, y: (v: number) => number): void {
  ctx.beginPath();
  let pen = false;
  for (let i = from; i <= to; i++) {
    const v = values[i];
    if (v === null || v === undefined) {
      pen = false;
      continue;
    }
    if (pen) ctx.lineTo(f.vp.x(i), y(v));
    else ctx.moveTo(f.vp.x(i), y(v));
    pen = true;
  }
}

/** Moving averages and Bollinger Bands over the candles. Bollinger: three lines and the band filled at 8 % alpha. */
export function drawOverlays(ctx: Ctx, f: Frame): void {
  const r = f.vp.visibleRange();
  if (!r || f.overlays.length === 0) return;
  const from = Math.max(0, r.from - 1);
  const to = Math.min(f.series.lastIndex(), r.to + 1);
  const y = (v: number): number => f.scale.y(v);
  ctx.lineJoin = 'miter';
  for (const e of f.overlays) {
    const color = e.spec.color;
    const l = e.calc.lines;
    if (e.spec.type === 'bollinger') {
      const upper = l.upper!;
      const lower = l.lower!;
      let first = -1;
      for (let i = from; i <= to; i++) {
        if (upper[i] !== null && upper[i] !== undefined) {
          first = i;
          break;
        }
      }
      if (first >= 0) {
        ctx.beginPath();
        for (let i = first; i <= to; i++) ctx[i === first ? 'moveTo' : 'lineTo'](f.vp.x(i), y(upper[i]!));
        for (let i = to; i >= first; i--) ctx.lineTo(f.vp.x(i), y(lower[i]!));
        ctx.closePath();
        ctx.globalAlpha = 0.08;
        ctx.fillStyle = color;
        ctx.fill();
        ctx.globalAlpha = 1;
      }
      ctx.strokeStyle = color;
      ctx.lineWidth = 1;
      for (const v of [upper, lower]) {
        tracePath(ctx, f, v, from, to, y);
        ctx.stroke();
      }
      ctx.lineWidth = 1.5;
      tracePath(ctx, f, l.mid!, from, to, y);
      ctx.stroke();
    } else {
      ctx.strokeStyle = color;
      ctx.lineWidth = 1.5;
      tracePath(ctx, f, l.main!, from, to, y);
      ctx.stroke();
    }
  }
}
