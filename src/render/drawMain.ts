import type { Ctx, Frame } from './frame.ts';
import { drawAxes } from './drawAxes.ts';
import { drawCandles } from './drawCandles.ts';
import { drawGrid } from './drawGrid.ts';
import { drawLine } from './drawLine.ts';
import { drawOverlays } from './drawIndicators.ts';
import { drawMarkers } from './drawMarkers.ts';
import { drawPriceLines, drawPriceLineTags } from './drawPriceLines.ts';
import { drawSubPanes } from './drawSubPanes.ts';

/** The main layer, in the order of the design doc: background, grid, series, lines, markers, axes. */
export function drawMain(ctx: Ctx, f: Frame): void {
  const { layout, theme } = f;
  ctx.fillStyle = theme.background;
  ctx.fillRect(0, 0, layout.width, layout.height);
  drawGrid(ctx, f);
  if (f.series.count > 0) {
    // With sub panes under the price, whatever the main pane draws must stay inside it.
    const clip = f.subs.length > 0;
    if (clip) {
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, layout.mainTop, layout.plotRight, layout.mainHeight);
      ctx.clip();
    }
    if (f.type === 'line' || f.type === 'area') drawLine(ctx, f);
    else drawCandles(ctx, f);
    drawOverlays(ctx, f);
    drawPriceLines(ctx, f);
    drawMarkers(ctx, f);
    if (clip) ctx.restore();
  }
  drawAxes(ctx, f);
  drawSubPanes(ctx, f);
  drawPriceLineTags(ctx, f);
  if (f.series.count === 0) {
    ctx.font = f.font;
    ctx.fillStyle = theme.textMuted;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(f.noDataText, layout.plotRight / 2, layout.mainHeight / 2);
    ctx.textAlign = 'left';
  }
}
