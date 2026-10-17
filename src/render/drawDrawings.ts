import type { Drawing } from '../core/drawings.ts';
import type { DrawState } from '../draw/controller.ts';
import { measureBox, shapeOf } from '../draw/geometry.ts';
import type { Px } from '../draw/geometry.ts';
import { makeMapper } from '../draw/mapper.ts';
import type { Mapper } from '../draw/mapper.ts';
import type { Ctx, Frame } from './frame.ts';
import { TAG_HEIGHT, TAG_PAD_X } from './frame.ts';

export interface DrawingsView {
  drawings: readonly Drawing[];
  state: DrawState;
}

const HANDLE = 9;
const PREVIEW_ALPHA = 0.75;
const ZONE_ALPHA = 0.1;

export function mapperOf(f: Frame): Mapper {
  const l = f.layout;
  return makeMapper({
    series: f.series,
    vp: f.vp,
    scale: f.scale,
    intervalMs: f.intervalMs,
    bounds: { left: l.plotLeft, right: l.plotRight, top: l.mainTop, bottom: l.mainTop + l.mainHeight },
  });
}

function paintDrawing(ctx: Ctx, f: Frame, m: Mapper, d: Pick<Drawing, 'type' | 'points' | 'text' | 'color'>, selected: boolean): void {
  const shape = shapeOf(d, m, f.theme.fontSize);
  ctx.strokeStyle = d.color;
  ctx.fillStyle = d.color;
  ctx.lineWidth = selected ? 2 : 1.5;
  if (shape.box) {
    const base = ctx.globalAlpha || 1;
    ctx.globalAlpha = base * ZONE_ALPHA;
    ctx.fillRect(shape.box.x, shape.box.y, shape.box.w, shape.box.h);
    ctx.globalAlpha = base;
  }
  if (shape.segments.length > 0) {
    ctx.beginPath();
    for (const s of shape.segments) {
      ctx.moveTo(s.a.x, s.a.y);
      ctx.lineTo(s.b.x, s.b.y);
    }
    ctx.stroke();
  }
  ctx.font = f.font;
  ctx.textBaseline = 'bottom';
  ctx.textAlign = 'left';
  for (const line of shape.fib) {
    ctx.lineWidth = 1;
    ctx.setLineDash(line.level === 0 || line.level === 1 ? [] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(line.seg.a.x, line.seg.a.y + 0.5);
    ctx.lineTo(line.seg.b.x, line.seg.b.y + 0.5);
    ctx.stroke();
    ctx.setLineDash([]);
    ctx.fillText(`${line.level}  ${f.fmt(line.price)}`, line.seg.a.x + 4, line.seg.a.y - 2);
  }
  if (shape.note) {
    const { box, pin } = shape.note;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(pin.x, pin.y);
    ctx.lineTo(pin.x < box.x ? box.x : box.x + box.w, pin.y < box.y ? box.y : box.y + box.h);
    ctx.stroke();
    ctx.fillRect(pin.x - 3, pin.y - 3, 6, 6);
    ctx.fillStyle = f.theme.background;
    ctx.fillRect(box.x, box.y, box.w, box.h);
    ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w - 1, box.h - 1);
    ctx.fillStyle = f.theme.text;
    ctx.textBaseline = 'middle';
    ctx.fillText(d.text ?? '', box.x + 6, box.y + box.h / 2 + 1);
  }
  if (selected) paintHandles(ctx, f, shape.handles, d.color);
}

function paintHandles(ctx: Ctx, f: Frame, handles: readonly Px[], color: string): void {
  ctx.lineWidth = 1.5;
  ctx.strokeStyle = color;
  ctx.fillStyle = f.theme.background;
  for (const h of handles) {
    ctx.fillRect(Math.round(h.x - HANDLE / 2), Math.round(h.y - HANDLE / 2), HANDLE, HANDLE);
    ctx.strokeRect(Math.round(h.x - HANDLE / 2) + 0.5, Math.round(h.y - HANDLE / 2) + 0.5, HANDLE - 1, HANDLE - 1);
  }
}

/** The ruler: a box between two points and `+12.40 (+5.30%) · 18 candles`. */
function paintMeasure(ctx: Ctx, f: Frame, m: Mapper, a: DrawState['pending'][number], b: DrawState['pending'][number]): void {
  const pa = m.px(a);
  const pb = m.px(b);
  const box = measureBox(pa, pb);
  const up = b.price >= a.price;
  const color = up ? f.theme.up : f.theme.down;
  ctx.fillStyle = color;
  ctx.globalAlpha = ZONE_ALPHA;
  ctx.fillRect(box.x, box.y, box.w, box.h);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = color;
  ctx.lineWidth = 1;
  ctx.setLineDash([4, 4]);
  ctx.strokeRect(box.x + 0.5, box.y + 0.5, box.w, box.h);
  ctx.setLineDash([]);
  const diff = b.price - a.price;
  const sign = diff >= 0 ? '+' : '−';
  const pct = a.price !== 0 ? (Math.abs(diff) / a.price) * 100 : 0;
  const candles = Math.round(Math.abs(m.indexOfTime(b.t) - m.indexOfTime(a.t)));
  const text = `${sign}${f.fmt(Math.abs(diff))} (${sign}${pct.toFixed(2)}%) · ${candles} candle${candles === 1 ? '' : 's'}`;
  ctx.font = f.font;
  const w = Math.ceil(ctx.measureText(text).width) + TAG_PAD_X * 2;
  const { left, right, top, bottom } = m.bounds;
  const x = Math.min(right - w, Math.max(left, Math.round(box.x + box.w / 2 - w / 2)));
  const y = Math.min(bottom - TAG_HEIGHT, Math.max(top, Math.round(box.y + box.h / 2 - TAG_HEIGHT / 2)));
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w, TAG_HEIGHT);
  ctx.fillStyle = f.theme.background;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
  ctx.fillText(text, x + TAG_PAD_X, y + TAG_HEIGHT / 2 + 1);
}

/** Drawings, the one being made, the ruler and the picked drawing's handles. Drawn on the overlay, above the candles. */
export function drawDrawings(ctx: Ctx, f: Frame, view: DrawingsView): void {
  const { drawings, state } = view;
  const l = f.layout;
  if (drawings.length === 0 && state.pending.length === 0 && !state.measure) return;
  const m = mapperOf(f);
  ctx.save();
  ctx.beginPath();
  ctx.rect(l.plotLeft, l.mainTop, l.plotRight - l.plotLeft, l.mainHeight);
  ctx.clip();
  for (const d of drawings) paintDrawing(ctx, f, m, d, d.id === state.selectedId);
  const first = state.pending[0];
  if (first && state.preview && state.tool) {
    ctx.globalAlpha = PREVIEW_ALPHA;
    if (state.tool === 'measure') paintMeasure(ctx, f, m, first, state.preview);
    else paintDrawing(ctx, f, m, { type: state.tool, points: [first, state.preview], color: state.color }, false);
    ctx.globalAlpha = 1;
  }
  if (state.measure) paintMeasure(ctx, f, m, state.measure.a, state.measure.b);
  ctx.restore();

  // A horizontal line names its price on the axis, like the lines for your own position.
  ctx.font = f.font;
  ctx.textBaseline = 'middle';
  ctx.textAlign = 'left';
  for (const d of drawings) {
    if (d.type !== 'hline') continue;
    const y = Math.round(f.scale.y(d.points[0]!.price));
    if (y < l.mainTop + TAG_HEIGHT / 2 || y > l.mainTop + l.mainHeight - TAG_HEIGHT / 2) continue;
    ctx.fillStyle = d.color;
    ctx.fillRect(l.plotRight + 1, y - TAG_HEIGHT / 2, l.axisWidth - 1, TAG_HEIGHT);
    ctx.fillStyle = f.theme.background;
    ctx.fillText(f.fmt(d.points[0]!.price), l.plotRight + TAG_PAD_X, y + 1);
  }
}
