import type { Ctx, Frame } from './frame.ts';

/** Horizontal lines at the price ticks and vertical lines at the time labels, in one path. */
export function drawGrid(ctx: Ctx, f: Frame): void {
  const { layout } = f;
  const bottom = layout.mainTop + layout.mainHeight;
  ctx.beginPath();
  ctx.lineWidth = 1;
  for (const p of f.ticks) {
    const y = Math.round(f.scale.y(p)) + 0.5;
    if (y < layout.mainTop || y > bottom) continue;
    ctx.moveTo(layout.plotLeft, y);
    ctx.lineTo(layout.plotRight, y);
  }
  for (const label of f.timeLabels) {
    const x = Math.round(label.x) + 0.5;
    if (x < layout.plotLeft || x > layout.plotRight) continue;
    ctx.moveTo(x, layout.mainTop);
    ctx.lineTo(x, layout.timeTop);
  }
  ctx.strokeStyle = f.theme.grid;
  ctx.stroke();
}
