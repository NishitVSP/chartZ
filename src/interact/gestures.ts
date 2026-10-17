export type Region = 'plot' | 'axis' | 'time' | 'outside';

/** What a gesture can do. The chart supplies these; tests supply recorders. */
export interface GestureTarget {
  region(x: number, y: number): Region;
  panBy(dxPx: number): void;
  zoomAt(x: number, factor: number): void;
  scaleBy(dyPx: number): void;
  resetAuto(): void;
  resetView(): void;
  showCrosshair(x: number, y: number): void;
  hideCrosshair(): void;
  now(): number;
  setTimer(fn: () => void, ms: number): number;
  clearTimer(id: number): void;
}

export interface PointerInput {
  id: number;
  type: string; // 'mouse' | 'touch' | 'pen'
  x: number; // CSS pixels inside the chart
  y: number;
  button: number;
}

export const HOLD_MS = 300;
export const HOLD_SLOP = 6;
export const MOUSE_SLOP = 3;
export const DOUBLE_MS = 300;
export const DOUBLE_DIST = 24;
const TAP_MS = 400;

type Mode = 'idle' | 'press' | 'pan' | 'axis' | 'crosshair' | 'pinch';

interface Tracked {
  type: string;
  x: number;
  y: number;
  startX: number;
  startY: number;
  startT: number;
  region: Region;
  /** The pointer has dragged (so releasing it is not a tap). */
  dragged: boolean;
}

/**
 * One code path for mouse, touch and pen. Mouse: drag the plot to pan, hover for the crosshair.
 * Touch: one finger drags, two fingers pinch, press and hold 300 ms shows the crosshair.
 * Both: drag the price axis to scale it, double-click/tap to reset (axis: scale, plot: view).
 */
export class Gestures {
  private target: GestureTarget;
  private pointers = new Map<number, Tracked>();
  private mode: Mode = 'idle';
  private holdTimer: number | null = null;
  private lastTap: { t: number; x: number; y: number } | null = null;
  private pinchDist = 0;
  private pinchMidX = 0;
  private pinchMidY = 0;

  constructor(target: GestureTarget) {
    this.target = target;
  }

  /** The pointer is down. Returns true when the chart wants it (the caller then captures it). */
  down(p: PointerInput): boolean {
    if (p.type === 'mouse' && p.button !== 0) return false;
    const region = this.target.region(p.x, p.y);
    if (region === 'outside' || region === 'time') return false;
    this.pointers.set(p.id, {
      type: p.type, x: p.x, y: p.y, startX: p.x, startY: p.y, startT: this.target.now(), region, dragged: false,
    });
    if (this.pointers.size >= 2) {
      this.clearHold();
      this.target.hideCrosshair();
      this.mode = 'pinch';
      this.measurePinch();
      return true;
    }
    if (region === 'axis') {
      this.mode = 'axis';
    } else if (p.type === 'touch') {
      this.mode = 'press';
      this.holdTimer = this.target.setTimer(() => this.hold(p.id), HOLD_MS);
    } else {
      this.mode = 'pan';
    }
    return true;
  }

  move(p: PointerInput): void {
    const t = this.pointers.get(p.id);
    if (!t) {
      // Mouse or pen hovering over the chart.
      if (p.type !== 'touch') {
        if (this.target.region(p.x, p.y) === 'plot') this.target.showCrosshair(p.x, p.y);
        else this.target.hideCrosshair();
      }
      return;
    }
    const dx = p.x - t.x;
    const dy = p.y - t.y;
    t.x = p.x;
    t.y = p.y;
    switch (this.mode) {
      case 'press':
        if (Math.hypot(p.x - t.startX, p.y - t.startY) > HOLD_SLOP) {
          this.clearHold();
          this.mode = 'pan';
          t.dragged = true;
          this.target.panBy(p.x - t.startX);
        }
        break;
      case 'pan':
        if (t.type === 'mouse' && Math.hypot(p.x - t.startX, p.y - t.startY) <= MOUSE_SLOP && !t.dragged) break;
        t.dragged = true;
        this.target.panBy(dx);
        if (t.type !== 'touch' && this.target.region(p.x, p.y) === 'plot') this.target.showCrosshair(p.x, p.y);
        break;
      case 'axis':
        t.dragged = true;
        this.target.scaleBy(dy);
        break;
      case 'crosshair':
        this.target.showCrosshair(p.x, p.y);
        break;
      case 'pinch':
        this.pinchStep();
        break;
      default:
        break;
    }
  }

  up(p: PointerInput): void {
    const t = this.pointers.get(p.id);
    if (!t) return;
    this.pointers.delete(p.id);
    this.clearHold();
    const wasMode = this.mode;
    if (this.pointers.size >= 1 && wasMode === 'pinch') {
      this.mode = 'idle'; // one finger lifted: wait for the next touch
    } else if (this.pointers.size === 0) {
      this.mode = 'idle';
    }
    if (wasMode === 'crosshair') {
      this.target.hideCrosshair();
      return;
    }
    if (wasMode === 'pinch') return;
    const quick = this.target.now() - t.startT <= TAP_MS;
    const still = Math.hypot(t.x - t.startX, t.y - t.startY) <= HOLD_SLOP && !t.dragged;
    if (quick && still) this.tap(t);
    if (t.type === 'touch') this.target.hideCrosshair();
  }

  cancel(p: PointerInput): void {
    const t = this.pointers.get(p.id);
    if (!t) return;
    this.pointers.delete(p.id);
    this.clearHold();
    if (this.pointers.size === 0) this.mode = 'idle';
    if (t.type === 'touch') this.target.hideCrosshair();
  }

  /** The mouse left the chart. */
  leave(): void {
    if (this.pointers.size === 0) this.target.hideCrosshair();
  }

  private hold(id: number): void {
    this.holdTimer = null;
    const t = this.pointers.get(id);
    if (!t || this.mode !== 'press') return;
    this.mode = 'crosshair';
    this.target.showCrosshair(t.x, t.y);
  }

  private tap(t: Tracked): void {
    const now = this.target.now();
    const last = this.lastTap;
    if (last && now - last.t <= DOUBLE_MS && Math.hypot(t.x - last.x, t.y - last.y) <= DOUBLE_DIST) {
      this.lastTap = null;
      if (t.region === 'axis') this.target.resetAuto();
      else this.target.resetView();
      return;
    }
    this.lastTap = { t: now, x: t.x, y: t.y };
  }

  private clearHold(): void {
    if (this.holdTimer !== null) this.target.clearTimer(this.holdTimer);
    this.holdTimer = null;
  }

  private measurePinch(): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return;
    this.pinchDist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    this.pinchMidX = (a.x + b.x) / 2;
    this.pinchMidY = (a.y + b.y) / 2;
  }

  private pinchStep(): void {
    const [a, b] = [...this.pointers.values()];
    if (!a || !b) return;
    const dist = Math.max(1, Math.hypot(a.x - b.x, a.y - b.y));
    const midX = (a.x + b.x) / 2;
    this.target.zoomAt(midX, dist / this.pinchDist);
    this.target.panBy(midX - this.pinchMidX);
    this.pinchDist = dist;
    this.pinchMidX = midX;
    this.pinchMidY = (a.y + b.y) / 2;
  }
}
