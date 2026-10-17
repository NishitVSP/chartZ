import type { Ctx, Frame } from './frame.ts';
import { TAG_PAD_X } from './frame.ts';

/** The price axis (right) and time axis (bottom): background strips, separators and labels. */
export function drawAxes(ctx: Ctx, f: Frame): void {
  const { layout, theme } = f;
  ctx.fillStyle = theme.background;
  ctx.fillRect(layout.plotRight, 0, layout.axisWidth, layout.height);
  ctx.fillRect(0, layout.timeTop, layout.width, layout.timeHeight);

  ctx.beginPath();
  ctx.lineWidth = 1;
  ctx.moveTo(layout.plotRight + 0.5, 0);
  ctx.lineTo(layout.plotRight + 0.5, layout.timeTop);
  ctx.moveTo(0, layout.timeTop + 0.5);
  ctx.lineTo(layout.width, layout.timeTop + 0.5);
  ctx.strokeStyle = theme.grid;
  ctx.stroke();

  ctx.font = f.font;
  ctx.fillStyle = theme.text;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  const bottom = layout.mainTop + layout.mainHeight;
  for (const p of f.ticks) {
    const y = f.scale.y(p);
    if (y < layout.mainTop + 6 || y > bottom - 6) continue;
    ctx.fillText(f.fmt(p), layout.plotRight + TAG_PAD_X, Math.round(y));
  }

  ctx.textAlign = 'center';
  const ty = layout.timeTop + layout.timeHeight / 2 + 1;
  for (const label of f.timeLabels) {
    if (label.x < 0 || label.x > layout.plotRight) continue;
    ctx.fillText(label.text, Math.round(label.x), ty);
  }
  ctx.textAlign = 'left';
}
