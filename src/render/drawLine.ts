import type { Ctx, Frame, Ohlc } from './frame.ts';

const bar: Ohlc = { o: 0, h: 0, l: 0, c: 0 };

export const LIVE_POINT = 5;

/** `line` and `area` charts: closes joined by a 1.5 px line, area also filled down to the pane bottom. */
export function drawLine(ctx: Ctx, f: Frame): void {
  const r = f.vp.visibleRange();
  if (!r) return;
  const bottom = f.layout.mainTop + f.layout.mainHeight;
  const trace = (): void => {
    for (let i = r.from; i <= r.to; i++) {
      f.source.at(i, bar);
      const x = f.vp.x(i);
      const y = f.scale.y(bar.c);
      if (i === r.from) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
    }
  };
  if (f.type === 'area') {
    ctx.beginPath();
    trace();
    ctx.lineTo(f.vp.x(r.to), bottom);
    ctx.lineTo(f.vp.x(r.from), bottom);
    ctx.closePath();
    const g = ctx.createLinearGradient(0, f.layout.mainTop, 0, bottom);
    g.addColorStop(0, f.theme.areaTop);
    g.addColorStop(1, f.theme.areaBottom);
    ctx.fillStyle = g;
    ctx.fill();
  }
  ctx.beginPath();
  trace();
  ctx.lineWidth = 1.5;
  ctx.lineJoin = 'miter';
  ctx.strokeStyle = f.theme.line;
  ctx.stroke();
  if (f.series.forming && r.to === f.series.lastIndex()) {
    f.source.at(r.to, bar);
    const s = LIVE_POINT;
    ctx.fillStyle = f.theme.line;
    ctx.fillRect(Math.round(f.vp.x(r.to) - s / 2), Math.round(f.scale.y(bar.c) - s / 2), s, s);
  }
}
