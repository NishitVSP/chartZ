import { slotEnd } from '../core/time.ts';
import { formatCountdown } from '../core/format.ts';
import type { Ctx, Frame } from './frame.ts';
import { TAG_HEIGHT, TAG_PAD_X } from './frame.ts';
import { LIVE_POINT } from './drawLine.ts';

export const PULSE_MS = 600;
const PULSE_GROW = 16;

export interface LastPriceInput {
  /** The close being drawn (tweened). */
  close: number;
  /** Server-aligned wall clock, for the countdown. */
  wallNow: number;
  /** Animation clock, for the pulse. */
  animNow: number;
  /** Start times (animation clock) of the pulses still running. */
  pulses: readonly number[];
  reducedMotion: boolean;
}

/** The dashed last-price line, its axis tag with the time left in the slot, and the tick pulse. */
export function drawLastPrice(ctx: Ctx, f: Frame, input: LastPriceInput): void {
  const forming = f.series.forming;
  if (!forming) return;
  const { layout, theme } = f;
  const half = TAG_HEIGHT;
  const top = layout.mainTop + half;
  const bottom = layout.mainTop + layout.mainHeight - half;
  const rawY = f.scale.y(input.close);
  const y = Math.round(Math.min(bottom, Math.max(top, rawY)));
  const colour = forming.c >= forming.o ? theme.up : theme.down;

  if (rawY >= layout.mainTop && rawY <= layout.mainTop + layout.mainHeight) {
    ctx.beginPath();
    ctx.lineWidth = 1;
    ctx.setLineDash([4, 4]);
    ctx.moveTo(layout.plotLeft, y + 0.5);
    ctx.lineTo(layout.plotRight, y + 0.5);
    ctx.strokeStyle = colour;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.font = f.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  ctx.fillStyle = colour;
  ctx.fillRect(layout.plotRight + 1, y - TAG_HEIGHT, layout.axisWidth - 1, TAG_HEIGHT * 2);
  ctx.fillStyle = theme.background;
  ctx.fillText(f.fmt(input.close), layout.plotRight + TAG_PAD_X, y - TAG_HEIGHT / 2);
  const left = formatCountdown(slotEnd(forming.t, f.intervalMs) - input.wallNow);
  ctx.fillText(left, layout.plotRight + TAG_PAD_X, y + TAG_HEIGHT / 2);

  if ((f.type === 'line' || f.type === 'area') && !input.reducedMotion) {
    const x = f.vp.x(f.series.lastIndex());
    if (x < layout.plotLeft || x > layout.plotRight) return;
    ctx.lineWidth = 1;
    for (const start of input.pulses) {
      const p = (input.animNow - start) / PULSE_MS;
      if (p < 0 || p >= 1) continue;
      const s = LIVE_POINT + p * PULSE_GROW;
      ctx.globalAlpha = 1 - p;
      ctx.strokeStyle = theme.line;
      ctx.strokeRect(Math.round(x - s / 2) + 0.5, Math.round(rawY - s / 2) + 0.5, Math.round(s), Math.round(s));
    }
    ctx.globalAlpha = 1;
  }
}
