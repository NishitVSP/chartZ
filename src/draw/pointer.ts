import { pointsNeeded } from '../core/drawings.ts';
import type { PointerInput } from '../interact/gestures.ts';
import type { DrawController } from './controller.ts';
import { DRAG_SLOP, MOUSE_TOLERANCE, NOTE_DOUBLE_MS, TOUCH_TOLERANCE } from './state.ts';
import type { Drag } from './state.ts';
import type { Mapper } from './mapper.ts';

/**
 * What a pointer does to the drawings: place points while a tool is armed, otherwise pick, drag a point or
 * drag a whole drawing. `down`, `move` and `up` return true when this owns the pointer, so the chart does not also pan.
 */
export class DrawPointer {
  private c: DrawController;
  private drag: Drag | null = null;
  private lastTap: { id: string; t: number } | null = null;

  constructor(controller: DrawController) {
    this.c = controller;
  }

  /** Forget a half-made drag (the tool changed). */
  reset(): void {
    this.drag = null;
  }

  /** The cursor to show over (x, y): crosshair while a tool is armed, a pointer over something that can be picked. */
  cursor(x: number, y: number): string {
    if (this.c.state.tool) return 'crosshair';
    const m = this.c.deps.mapper();
    return m && this.c.topHit(x, y, TOUCH_TOLERANCE / 2, m) ? 'pointer' : '';
  }

  down(p: PointerInput): boolean {
    if (p.type === 'mouse' && p.button !== 0) return false;
    const m = this.c.deps.mapper();
    if (!m || !this.inPlot(p, m)) return false;
    if (this.c.state.tool) return this.downTool(p, m);
    const tol = p.type === 'mouse' ? MOUSE_TOLERANCE : TOUCH_TOLERANCE;
    const found = this.c.topHit(p.x, p.y, tol, m);
    if (!found) {
      if (this.c.state.selectedId !== null) this.c.select(null); // a click on empty chart lets go; the same press still pans
      this.c.deps.redraw();
      return false;
    }
    this.c.select(found.drawing.id);
    if (typeof found.hit === 'object') {
      this.drag = { kind: 'handle', id: p.id, drawing: found.drawing.id, index: found.hit.handle, moved: false };
    } else {
      this.drag = { kind: 'move', id: p.id, origin: found.drawing, idx: m.indexAtX(p.x), price: m.priceAtY(p.y), moved: false, x: p.x, y: p.y };
    }
    this.c.deps.redraw();
    return true;
  }

  move(p: PointerInput): boolean {
    const m = this.c.deps.mapper();
    if (!m) return false;
    const d = this.drag;
    const s = this.c.state;
    if (!d || d.id !== p.id) {
      if (s.pending.length > 0) {
        s.preview = m.point(p.x, p.y);
        this.c.deps.redraw();
      }
      return false;
    }
    switch (d.kind) {
      case 'create':
        if (Math.hypot(p.x - d.x, p.y - d.y) > DRAG_SLOP) d.moved = true;
        s.preview = m.point(p.x, p.y);
        break;
      case 'handle':
        d.moved = true;
        this.c.edit(d.drawing, (q) => ({ ...q, points: q.points.map((pt, i) => (i === d.index ? m.point(p.x, p.y) : pt)) }));
        break;
      case 'move': {
        if (Math.hypot(p.x - d.x, p.y - d.y) > 2) d.moved = true;
        const di = m.indexAtX(p.x) - d.idx;
        const dp = m.priceAtY(p.y) - d.price;
        const flat = d.origin.type === 'hline'; // a horizontal line only moves up and down
        this.c.edit(d.origin.id, (q) => ({
          ...q,
          points: d.origin.points.map((pt) => ({ t: flat ? pt.t : m.timeOfIndex(m.indexOfTime(pt.t) + di), price: pt.price + dp })),
        }));
        break;
      }
      default:
        break;
    }
    this.c.deps.redraw();
    return true;
  }

  up(p: PointerInput): boolean {
    const d = this.drag;
    const m = this.c.deps.mapper();
    if (!d || d.id !== p.id) return false;
    this.drag = null;
    if (d.kind === 'create') {
      if (d.moved && m) this.c.finish(m.point(p.x, p.y));
      this.c.deps.redraw();
    } else if (d.kind === 'handle' || d.kind === 'move') {
      if (d.moved) this.c.deps.changed(this.c.deps.drawings());
      else this.tapped(d.kind === 'move' ? d.origin.id : d.drawing);
    }
    return true;
  }

  cancel(p: PointerInput): void {
    if (this.drag && this.drag.id === p.id) this.drag = null;
  }

  private downTool(p: PointerInput, m: Mapper): boolean {
    const s = this.c.state;
    const tool = s.tool!;
    const pt = m.point(p.x, p.y);
    if (s.pending.length === 0) {
      if (pointsNeeded(tool) === 1) {
        this.c.finish(pt);
        this.drag = { kind: 'consumed', id: p.id };
        return true;
      }
      s.pending = [pt];
      s.measure = null;
      s.preview = pt;
      this.drag = { kind: 'create', id: p.id, x: p.x, y: p.y, moved: false };
      this.c.deps.progress({ tool, placed: 1, needed: 2 });
      this.c.deps.redraw();
      return true;
    }
    this.c.finish(pt);
    this.drag = { kind: 'consumed', id: p.id };
    return true;
  }

  /** A press on a drawing that did not move: tapped twice quickly, a note asks for its words. */
  private tapped(id: string): void {
    const now = this.c.deps.now();
    const d = this.c.deps.drawings().find((q) => q.id === id);
    if (d && d.type === 'note' && this.lastTap && this.lastTap.id === id && now - this.lastTap.t <= NOTE_DOUBLE_MS) {
      this.lastTap = null;
      this.c.deps.edit(d);
      return;
    }
    this.lastTap = { id, t: now };
  }

  private inPlot(p: PointerInput, m: Mapper): boolean {
    const b = m.bounds;
    return p.x >= b.left && p.x <= b.right && p.y >= b.top && p.y <= b.bottom;
  }
}
