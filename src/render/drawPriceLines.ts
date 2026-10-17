import type { Ctx, Frame } from './frame.ts';
import { TAG_HEIGHT, TAG_PAD_X } from './frame.ts';
import { pinSide } from '../core/priceScale.ts';

const DASH = { solid: [] as number[], dashed: [6, 4], dotted: [2, 3] };

/**
 * Spread tag centres so none overlap: sorted by y, at least `gap` apart, kept inside [top, bottom].
 * Returns the new centres in the original order.
 */
export function spreadTags(ys: readonly number[], gap: number, top: number, bottom: number): number[] {
  const order = ys.map((_, i) => i).sort((a, b) => ys[a]! - ys[b]!);
  const out = order.map((i) => Math.min(bottom, Math.max(top, ys[i]!)));
  for (let k = 1; k < out.length; k++) out[k] = Math.max(out[k]!, out[k - 1]! + gap);
  if (out.length > 0 && out[out.length - 1]! > bottom) {
    out[out.length - 1] = bottom;
    for (let k = out.length - 2; k >= 0; k--) out[k] = Math.min(out[k]!, out[k + 1]! - gap);
  }
  const result = new Array<number>(ys.length);
  order.forEach((orig, k) => {
    result[orig] = out[k]!;
  });
  return result;
}

/** Full-width lines for the price lines inside the shown range. */
export function drawPriceLines(ctx: Ctx, f: Frame): void {
  ctx.lineWidth = 1;
  for (const line of f.lines) {
    if (pinSide(line.price, f.range)) continue;
    const y = Math.round(f.scale.y(line.price)) + 0.5;
    ctx.beginPath();
    ctx.setLineDash(DASH[line.style ?? 'dashed']);
    ctx.moveTo(f.layout.plotLeft, y);
    ctx.lineTo(f.layout.plotRight, y);
    ctx.strokeStyle = line.color;
    ctx.stroke();
  }
  ctx.setLineDash([]);
}

/** The price-axis tags of the price lines. A line outside the range is pinned to the edge with an arrow. */
export function drawPriceLineTags(ctx: Ctx, f: Frame): void {
  if (f.lines.length === 0) return;
  const { layout } = f;
  const half = TAG_HEIGHT / 2;
  const top = layout.mainTop + half;
  const bottom = layout.mainTop + layout.mainHeight - half;
  const ys = f.lines.map((line) => {
    const side = pinSide(line.price, f.range);
    return side === 'above' ? top : side === 'below' ? bottom : f.scale.y(line.price);
  });
  const placed = spreadTags(ys, TAG_HEIGHT + 2, top, bottom);
  ctx.font = f.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  f.lines.forEach((line, i) => {
    const side = pinSide(line.price, f.range);
    const text = `${side === 'above' ? '↑ ' : side === 'below' ? '↓ ' : ''}${line.label}`;
    const w = Math.max(layout.axisWidth, Math.ceil(ctx.measureText(text).width) + TAG_PAD_X * 2);
    const y = Math.round(placed[i]!);
    ctx.fillStyle = line.color;
    ctx.fillRect(layout.width - w, y - half, w, TAG_HEIGHT);
    ctx.fillStyle = f.theme.background;
    ctx.fillText(text, layout.width - w + TAG_PAD_X, y);
  });
}
