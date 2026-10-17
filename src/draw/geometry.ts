import { FIB_LEVELS } from '../core/drawings.ts';
import type { Drawing, Point } from '../core/drawings.ts';
import type { Mapper } from './mapper.ts';

export interface Px {
  x: number;
  y: number;
}

export interface Seg {
  a: Px;
  b: Px;
}

export interface Box {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface FibLine {
  level: number;
  price: number;
  seg: Seg;
}

/** Everything one drawing is made of, in pixels. */
export interface Shape {
  segments: Seg[];
  /** An outlined, lightly filled box (a zone or a ruler). */
  box: Box | null;
  fib: FibLine[];
  /** A note's text box and the point it is pinned to. */
  note: { box: Box; pin: Px } | null;
  /** The draggable squares. */
  handles: Px[];
}

/** What a hit on a drawing means: one of its points (by index), or the drawing as a whole. */
export type Hit = { handle: number } | 'body';

type Shaped = Pick<Drawing, 'type' | 'points' | 'text'>;

export const noteSize = (text: string, fontSize: number): { w: number; h: number } => ({
  w: Math.max(24, Math.ceil(text.length * fontSize * 0.62) + 12),
  h: fontSize + 10,
});

const NOTE_GAP = 8;

export function distToSegment(p: Px, s: Seg): number {
  const dx = s.b.x - s.a.x;
  const dy = s.b.y - s.a.y;
  const len2 = dx * dx + dy * dy;
  const u = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((p.x - s.a.x) * dx + (p.y - s.a.y) * dy) / len2));
  return Math.hypot(p.x - (s.a.x + u * dx), p.y - (s.a.y + u * dy));
}

/** The line from `a` through `b`, carried on to the edge of the plot (past it, so a clip hides the end). */
function extend(a: Px, b: Px, m: Mapper): Seg {
  const { left, right, top, bottom } = m.bounds;
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) < 1e-6) return { a, b: { x: a.x, y: dy >= 0 ? bottom + 1 : top - 1 } };
  const x = dx > 0 ? right + 1 : left - 1;
  return { a, b: { x, y: a.y + (dy / dx) * (x - a.x) } };
}

function boxOf(a: Px, b: Px): Box {
  return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
}

function edgesOf(r: Box): Seg[] {
  const tl = { x: r.x, y: r.y };
  const tr = { x: r.x + r.w, y: r.y };
  const br = { x: r.x + r.w, y: r.y + r.h };
  const bl = { x: r.x, y: r.y + r.h };
  return [
    { a: tl, b: tr },
    { a: tr, b: br },
    { a: br, b: bl },
    { a: bl, b: tl },
  ];
}

const empty = (): Shape => ({ segments: [], box: null, fib: [], note: null, handles: [] });

export function shapeOf(d: Shaped, m: Mapper, fontSize: number): Shape {
  const s = empty();
  const px = d.points.map((p: Point) => m.px(p));
  const a = px[0];
  const b = px[1];
  if (!a) return s;
  const { left, right } = m.bounds;
  switch (d.type) {
    case 'hline':
      s.segments.push({ a: { x: left, y: a.y }, b: { x: right, y: a.y } });
      s.handles.push({ x: Math.min(right - 12, Math.max(left + 12, a.x)), y: a.y });
      break;
    case 'trend':
      if (b) s.segments.push({ a, b });
      s.handles.push(...px);
      break;
    case 'ray':
      if (b) s.segments.push(extend(a, b, m));
      s.handles.push(...px);
      break;
    case 'rect':
      if (b) {
        s.box = boxOf(a, b);
        s.segments.push(...edgesOf(s.box));
      }
      s.handles.push(...px);
      break;
    case 'fib':
      if (b) {
        const x1 = Math.min(a.x, b.x);
        for (const level of FIB_LEVELS) {
          const y = b.y + (a.y - b.y) * level;
          s.fib.push({
            level,
            price: d.points[1]!.price + (d.points[0]!.price - d.points[1]!.price) * level,
            seg: { a: { x: x1, y }, b: { x: right, y } },
          });
        }
        s.segments.push({ a, b }); // the swing the levels come from
      }
      s.handles.push(...px);
      break;
    case 'note': {
      const size = noteSize(d.text ?? '', fontSize);
      // Right of the point, unless that would run off the plot: then left of it. Above, unless that would run off the top.
      const x = a.x + NOTE_GAP + size.w > right ? a.x - NOTE_GAP - size.w : a.x + NOTE_GAP;
      const y = a.y - NOTE_GAP - size.h < m.bounds.top ? a.y + NOTE_GAP : a.y - NOTE_GAP - size.h;
      const box = { x, y, w: size.w, h: size.h };
      s.note = { box, pin: a };
      s.handles.push(a);
      break;
    }
  }
  return s;
}

/** The ruler: a box between two points. Not a drawing, so not a Shape. */
export function measureBox(a: Px, b: Px): Box {
  return boxOf(a, b);
}

const inside = (p: Px, r: Box, pad: number): boolean => p.x >= r.x - pad && p.x <= r.x + r.w + pad && p.y >= r.y - pad && p.y <= r.y + r.h + pad;

/**
 * Is (x, y) on this drawing? Handles first (only when `withHandles`, i.e. the drawing is selected), then
 * its lines or its note box. A zone or a Fibonacci band is grabbed by its edge, never its inside, so
 * dragging over one still pans the chart.
 */
export function hitTest(d: Shaped, x: number, y: number, tol: number, withHandles: boolean, m: Mapper, fontSize: number): Hit | null {
  const shape = shapeOf(d, m, fontSize);
  const p = { x, y };
  if (withHandles) {
    for (let i = shape.handles.length - 1; i >= 0; i--) {
      if (Math.hypot(shape.handles[i]!.x - x, shape.handles[i]!.y - y) <= tol) return { handle: i };
    }
  }
  for (const seg of shape.segments) if (distToSegment(p, seg) <= tol) return 'body';
  for (const f of shape.fib) if (distToSegment(p, f.seg) <= tol) return 'body';
  if (shape.note && (inside(p, shape.note.box, tol / 2) || Math.hypot(shape.note.pin.x - x, shape.note.pin.y - y) <= tol)) return 'body';
  return null;
}
