import type { Ctx, Frame, Ohlc } from './frame.ts';

const bar: Ohlc = { o: 0, h: 0, l: 0, c: 0 };

/** Body width: 70 % of the spacing, at least 1, made odd so a 1 px wick sits in the middle. */
export function bodyWidth(barSpacing: number): number {
  const w = Math.max(1, Math.floor(barSpacing * 0.7));
  return w % 2 === 0 ? w - 1 || 1 : w;
}

/**
 * Candles in four paths: up wicks, down wicks, up bodies, down bodies. Hollow-up draws rising bodies as
 * outlines. Wicks stop at the body so a hollow body stays empty. Nothing outside the visible range is touched.
 */
export function drawCandles(ctx: Ctx, f: Frame): void {
  const r = f.vp.visibleRange();
  if (!r) return;
  const wickOnly = f.vp.barSpacing < 3;
  const bw = bodyWidth(f.vp.barSpacing);
  const half = (bw - 1) / 2;
  ctx.lineWidth = 1;

  const wicks = (up: boolean): void => {
    ctx.beginPath();
    for (let i = r.from; i <= r.to; i++) {
      f.source.at(i, bar);
      if (bar.c >= bar.o !== up) continue;
      const x = Math.round(f.vp.x(i)) + 0.5;
      const yh = Math.round(f.scale.y(bar.h));
      const yl = Math.round(f.scale.y(bar.l));
      if (wickOnly) {
        ctx.moveTo(x, yh);
        ctx.lineTo(x, yl);
        continue;
      }
      const top = Math.round(f.scale.y(Math.max(bar.o, bar.c)));
      const bottom = Math.max(top + 1, Math.round(f.scale.y(Math.min(bar.o, bar.c))));
      ctx.moveTo(x, yh);
      ctx.lineTo(x, top);
      ctx.moveTo(x, bottom);
      ctx.lineTo(x, yl);
    }
    ctx.strokeStyle = up ? f.theme.up : f.theme.down;
    ctx.stroke();
  };

  const bodies = (up: boolean): void => {
    const hollow = up && f.candleStyle === 'hollowUp';
    ctx.beginPath();
    for (let i = r.from; i <= r.to; i++) {
      f.source.at(i, bar);
      if (bar.c >= bar.o !== up) continue;
      const x0 = Math.round(f.vp.x(i)) - half;
      const top = Math.round(f.scale.y(Math.max(bar.o, bar.c)));
      const h = Math.max(1, Math.round(f.scale.y(Math.min(bar.o, bar.c))) - top);
      if (hollow) ctx.rect(x0 + 0.5, top + 0.5, bw - 1, h - 1);
      else ctx.rect(x0, top, bw, h);
    }
    if (hollow) {
      ctx.strokeStyle = f.theme.up;
      ctx.stroke();
    } else {
      ctx.fillStyle = up ? f.theme.up : f.theme.down;
      ctx.fill();
    }
  };

  wicks(true);
  wicks(false);
  if (!wickOnly) {
    bodies(true);
    bodies(false);
  }
}
