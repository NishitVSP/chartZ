import { MAX_DRAWINGS, newDrawingId, pointsNeeded, sanitizeDrawings } from '../core/drawings.ts';
import type { Drawing, DrawingKind, DrawingTool, Point } from '../core/drawings.ts';
import type { PointerInput } from '../interact/gestures.ts';
import { hitTest } from './geometry.ts';
import type { Hit } from './geometry.ts';
import type { Mapper } from './mapper.ts';
import { DrawPointer } from './pointer.ts';
import { DEFAULT_NOTE } from './state.ts';
import type { DrawDeps, DrawState } from './state.ts';

export { createDrawState } from './state.ts';
export type { DrawDeps, DrawProgress, DrawState } from './state.ts';

/**
 * Drawing, selecting, moving and deleting. Pure of the DOM: the chart gives it pointer input and a mapper
 * between points on the chart and pixels, and it reports through `DrawDeps`. The pointer methods return
 * true when it owns the pointer, so the chart does not also pan.
 */
export class DrawController {
  readonly state: DrawState;
  readonly deps: DrawDeps;
  private pointer: DrawPointer;

  constructor(deps: DrawDeps, state: DrawState) {
    this.deps = deps;
    this.state = state;
    this.pointer = new DrawPointer(this);
  }

  down = (p: PointerInput): boolean => this.pointer.down(p);
  move = (p: PointerInput): boolean => this.pointer.move(p);
  up = (p: PointerInput): boolean => this.pointer.up(p);
  cancel = (p: PointerInput): void => this.pointer.cancel(p);
  cursor = (x: number, y: number): string => this.pointer.cursor(x, y);

  selected(): Drawing | undefined {
    return this.deps.drawings().find((d) => d.id === this.state.selectedId);
  }

  setTool(tool: DrawingTool | null): void {
    const s = this.state;
    s.tool = tool;
    s.pending = [];
    s.preview = null;
    s.measure = null;
    this.pointer.reset();
    if (tool !== null) this.select(null);
    this.deps.progress(tool === null ? null : { tool, placed: 0, needed: pointsNeeded(tool) });
    this.deps.redraw();
  }

  setColor(color: string): void {
    this.state.color = color;
    const d = this.selected();
    if (d) this.update(d.id, { color });
  }

  /** A restored list (a new chart, or a new contract). Nothing is drawn, picked or half-made any more. */
  replace(list: readonly unknown[]): void {
    this.deps.store(sanitizeDrawings(list));
    this.setTool(null);
    this.select(null);
  }

  update(id: string, patch: { text?: string; color?: string }): void {
    const list = this.deps.drawings();
    if (!list.some((d) => d.id === id)) return;
    const next = list.map((d) => (d.id === id ? { ...d, ...patch } : d));
    this.deps.store(next);
    this.deps.changed(next);
    this.deps.redraw();
  }

  deleteSelected(): boolean {
    const id = this.state.selectedId;
    if (id === null) return false;
    const next = this.deps.drawings().filter((d) => d.id !== id);
    this.deps.store(next);
    this.select(null);
    this.deps.changed(next);
    this.deps.redraw();
    return true;
  }

  clear(): void {
    this.deps.store([]);
    this.select(null);
    this.deps.changed([]);
    this.deps.redraw();
  }

  /** Escape backs out one step; Delete or Backspace removes the picked drawing. Returns true when it used the key. */
  key(key: string): boolean {
    const s = this.state;
    if (key === 'Escape') {
      if (s.pending.length > 0 && s.tool) {
        this.setTool(s.tool); // start the same tool over
        return true;
      }
      if (s.tool !== null) {
        this.setTool(null);
        return true;
      }
      if (s.measure !== null) {
        s.measure = null;
        this.deps.redraw();
        return true;
      }
      if (s.selectedId !== null) {
        this.select(null);
        this.deps.redraw();
        return true;
      }
      return false;
    }
    if (key === 'Delete' || key === 'Backspace') return this.deleteSelected();
    return false;
  }

  /** The last point is placed: make the drawing (or show the ruler). */
  finish(last: Point): void {
    const s = this.state;
    const tool = s.tool;
    if (!tool) return;
    const points = [...s.pending, last];
    s.pending = [];
    s.preview = null;
    if (tool === 'measure') {
      s.measure = { a: points[0]!, b: points[1] ?? last };
      this.deps.progress({ tool, placed: 0, needed: 2 });
      return;
    }
    const list = this.deps.drawings();
    if (list.length >= MAX_DRAWINGS) {
      this.setTool(null);
      return;
    }
    const drawing: Drawing = { id: newDrawingId(), type: tool as DrawingKind, points, color: s.color };
    if (tool === 'note') drawing.text = DEFAULT_NOTE;
    const next = [...list, drawing];
    this.deps.store(next);
    s.tool = null;
    this.deps.progress(null);
    this.select(drawing.id);
    this.deps.changed(next);
    if (tool === 'note') this.deps.edit(drawing);
  }

  select(id: string | null): void {
    if (this.state.selectedId === id) return;
    this.state.selectedId = id;
    this.deps.selection(id);
  }

  edit(id: string, fn: (d: Drawing) => Drawing): void {
    this.deps.store(this.deps.drawings().map((d) => (d.id === id ? fn(d) : d)));
  }

  /** The drawing under (x, y), the selected one first, then the newest. */
  topHit(x: number, y: number, tol: number, m: Mapper): { drawing: Drawing; hit: Hit } | null {
    const list = this.deps.drawings();
    const fontSize = this.deps.fontSize();
    const sel = list.find((d) => d.id === this.state.selectedId);
    if (sel) {
      const hit = hitTest(sel, x, y, tol, true, m, fontSize);
      if (hit) return { drawing: sel, hit };
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const hit = hitTest(list[i]!, x, y, tol, false, m, fontSize);
      if (hit) return { drawing: list[i]!, hit };
    }
    return null;
  }
}

