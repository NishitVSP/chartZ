import type { Ctx, Frame, Ohlc } from './frame.ts';

const bar: Ohlc = { o: 0, h: 0, l: 0, c: 0 };

/**
 * Buy markers: an upward triangle under the candle's low, in the up colour. Sell markers: a downward
 * triangle above the high, in the down colour. Several markers on one candle stack outward.
 */
export function drawMarkers(ctx: Ctx, f: Frame): void {
  if (f.markers.length === 0) return;
  const r = f.vp.visibleRange();
  if (!r) return;
  const size = Math.min(14, Math.max(8, Math.round(f.vp.barSpacing * 1.1)));
  const stacks = new Map<string, number>();
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  for (const m of f.markers) {
    const idx = f.series.indexAtTime(m.t);
    if (idx < r.from || idx > r.to) continue;
    f.source.at(idx, bar);
    const key = `${idx}${m.kind}`;
    const n = stacks.get(key) ?? 0;
    stacks.set(key, n + 1);
    const x = f.vp.x(idx);
    const up = m.kind === 'buy';
    const gap = 4 + n * (size + 2);
    const apex = up ? f.scale.y(bar.l) + gap : f.scale.y(bar.h) - gap;
    const base = up ? apex + size : apex - size;
    ctx.beginPath();
    ctx.moveTo(x, apex);
    ctx.lineTo(x - size / 2, base);
    ctx.lineTo(x + size / 2, base);
    ctx.closePath();
    ctx.fillStyle = up ? f.theme.up : f.theme.down;
    ctx.fill();
    if (m.label && size >= 11) {
      ctx.font = `700 ${size - 4}px ${f.theme.fontFamily}`;
      ctx.fillStyle = f.theme.background;
      ctx.fillText(m.label.slice(0, 2), x, up ? base - size * 0.3 : base + size * 0.3);
    }
  }
  ctx.textAlign = 'left';
}
