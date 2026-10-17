import type { Time } from './types.ts';

/** `measure` is a ruler: it shows a distance and is never saved. The rest are drawings that stay. */
export type DrawingTool = 'hline' | 'trend' | 'ray' | 'rect' | 'fib' | 'note' | 'measure';
export type DrawingKind = Exclude<DrawingTool, 'measure'>;

/** A place on the chart: a candle's time and a price. It stays put when the candle size changes. */
export interface Point {
  t: Time;
  price: number;
}

export interface Drawing {
  id: string;
  type: DrawingKind;
  /** One point for `hline` and `note`, two for the rest. */
  points: Point[];
  color: string;
  /** The words of a `note`. */
  text?: string;
}

export const MAX_DRAWINGS = 100;
export const MAX_NOTE_LENGTH = 60;
/** 0 % sits on the second point and 100 % on the first, as on every charting site. */
export const FIB_LEVELS: readonly number[] = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1];

const KINDS: readonly string[] = ['hline', 'trend', 'ray', 'rect', 'fib', 'note'];

export function pointsNeeded(tool: DrawingTool): number {
  return tool === 'hline' || tool === 'note' ? 1 : 2;
}

export function isKind(tool: string): tool is DrawingKind {
  return KINDS.includes(tool);
}

let counter = 0;
export function newDrawingId(): string {
  counter += 1;
  return `d${Date.now().toString(36)}${counter.toString(36)}`;
}

const finite = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

/** Whatever a host restored from storage, made safe: bad rows are dropped, text is cut, the list is capped. */
export function sanitizeDrawings(list: readonly unknown[]): Drawing[] {
  const out: Drawing[] = [];
  const ids = new Set<string>();
  for (const raw of list) {
    if (out.length >= MAX_DRAWINGS) break;
    if (typeof raw !== 'object' || raw === null) continue;
    const d = raw as Record<string, unknown>;
    if (typeof d.id !== 'string' || ids.has(d.id) || typeof d.type !== 'string' || !isKind(d.type)) continue;
    if (typeof d.color !== 'string' || !Array.isArray(d.points)) continue;
    const need = pointsNeeded(d.type);
    const points: Point[] = [];
    for (const p of d.points.slice(0, need)) {
      const q = p as Record<string, unknown> | null;
      if (q && finite(q.t) && finite(q.price)) points.push({ t: q.t, price: q.price });
    }
    if (points.length !== need) continue;
    const drawing: Drawing = { id: d.id, type: d.type, points, color: d.color };
    if (d.type === 'note') drawing.text = typeof d.text === 'string' ? d.text.slice(0, MAX_NOTE_LENGTH) : '';
    ids.add(d.id);
    out.push(drawing);
  }
  return out;
}
