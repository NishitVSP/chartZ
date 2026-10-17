import { formatSlotTime } from '../core/time.ts';
import type { Ctx, Frame } from './frame.ts';
import { TAG_HEIGHT, TAG_PAD_X } from './frame.ts';
import { subValueAt } from './indicatorFrame.ts';

export interface CrosshairInput {
  /** Pointer position in CSS pixels, inside the plot. */
  x: number;
  y: number;
  /** The candle index under the pointer. */
  index: number;
}

/** A vertical line on the candle's centre, a horizontal line at the pointer, and tags on both axes. */
export function drawCrosshair(ctx: Ctx, f: Frame, c: CrosshairInput): void {
  if (c.index < 0 || c.index > f.series.lastIndex()) return;
  const { layout, theme } = f;
  const x = Math.round(f.vp.x(c.index)) + 0.5;
  const inMain = c.y >= layout.mainTop && c.y <= layout.mainTop + layout.mainHeight;
  // Over a sub pane the horizontal line and its tag read that pane's own value.
  const sub = f.subs.find((p) => c.y >= p.top && c.y <= p.top + p.height);
  const guide = inMain || sub !== undefined;
  const y = Math.round(c.y) + 0.5;

  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeStyle = theme.crosshair;
  ctx.moveTo(x, layout.mainTop);
  ctx.lineTo(x, layout.timeTop);
  if (guide) {
    ctx.moveTo(layout.plotLeft, y);
    ctx.lineTo(layout.plotRight, y);
  }
  ctx.stroke();
  ctx.setLineDash([]);

  ctx.font = f.font;
  ctx.textBaseline = 'middle';
  ctx.fillStyle = theme.accent;
  if (guide) {
    ctx.fillRect(layout.plotRight + 1, Math.round(c.y - TAG_HEIGHT / 2), layout.axisWidth - 1, TAG_HEIGHT);
    ctx.fillStyle = theme.accentText;
    ctx.textAlign = 'left';
    ctx.fillText(f.fmt(sub ? subValueAt(sub, c.y) : f.scale.priceAt(c.y)), layout.plotRight + TAG_PAD_X, Math.round(c.y));
  }
  const text = formatSlotTime(f.series.timeAt(c.index), f.intervalMs, f.tzOffsetMs);
  const w = Math.ceil(ctx.measureText(text).width) + TAG_PAD_X * 2;
  const left = Math.min(layout.width - w, Math.max(0, Math.round(x - w / 2)));
  ctx.fillStyle = theme.accent;
  ctx.fillRect(left, layout.timeTop + 1, w, layout.timeHeight - 1);
  ctx.fillStyle = theme.accentText;
  ctx.textAlign = 'left';
  ctx.fillText(text, left + TAG_PAD_X, layout.timeTop + layout.timeHeight / 2 + 1);
}
