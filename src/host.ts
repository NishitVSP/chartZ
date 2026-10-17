import type { ChartEvents } from './core/types.ts';
import type { Emitter } from './core/emitter.ts';
import { crosshairCandle } from './dom/legendSync.ts';
import type { ChartState } from './chartState.ts';
import type { DrawController } from './draw/controller.ts';
import type { Frame, Layout } from './render/frame.ts';
import { SCROLL_TWEEN_MS } from './render/frameBuilder.ts';

/** What the interaction modules may do to the chart. */
export interface ChartHost {
  root: HTMLElement;
  state: ChartState;
  draw: DrawController;
  /** Move the crosshair to a pixel position in the plot, or hide it with null. */
  setCrosshair(pos: { x: number; y: number } | null): void;
  /** The view changed (pan, zoom, reset): redraw and check the events. */
  viewChanged(): void;
  /** Stop a running scroll-to-live animation (the user took over). */
  cancelAnimation(): void;
  invalidate(layer: 'main' | 'overlay'): void;
  scrollToLive(): void;
  /** The layout of the last drawn frame, or null before the first one. */
  layout(): Layout | null;
  /** Run `fn` when the chart is destroyed (remove listeners here). */
  addDisposer(fn: () => void): void;
}

export interface HostDeps {
  root: HTMLElement;
  state: ChartState;
  draw: DrawController;
  events: Emitter<ChartEvents>;
  invalidate(layer: 'main' | 'overlay'): void;
  invalidateAll(): void;
  updateLegend(): void;
  isDestroyed(): boolean;
  lastFrame(): Frame | null;
  now(): number;
}

export function createHost(d: HostDeps): ChartHost & { dispose(): void } {
  const s = d.state;
  const disposers: (() => void)[] = [];
  return {
    root: d.root,
    state: s,
    draw: d.draw,
    setCrosshair(pos) {
      if (d.isDestroyed()) return;
      const frame = d.lastFrame();
      let next: ChartState['crosshair'] = null;
      if (pos && s.series.count > 0 && frame) {
        const idx = Math.round(s.vp.indexAt(pos.x));
        const inPlot = pos.x >= 0 && pos.x <= frame.layout.plotRight && idx >= 0 && idx <= s.series.lastIndex();
        if (inPlot) next = { x: pos.x, y: pos.y, index: idx };
      }
      s.crosshair = next;
      const candle = crosshairCandle(s);
      const key = candle ? candle.t : null;
      if (key !== s.lastCrosshairTime) {
        s.lastCrosshairTime = key;
        d.events.emit('crosshair', candle);
      }
      d.updateLegend();
      d.invalidate('overlay');
    },
    viewChanged() {
      d.invalidateAll();
    },
    cancelAnimation() {
      s.rightAnimating = false;
    },
    invalidate: d.invalidate,
    scrollToLive() {
      if (d.isDestroyed()) return;
      if (s.options.reducedMotion) {
        s.vp.goLive();
      } else {
        s.rightTween.jump(s.vp.rightIndex);
        s.rightTween.set(s.vp.liveRightIndex(), d.now(), SCROLL_TWEEN_MS);
        s.rightAnimating = true;
      }
      d.invalidateAll();
    },
    layout() {
      return d.lastFrame()?.layout ?? null;
    },
    addDisposer(fn) {
      disposers.push(fn);
    },
    dispose() {
      for (const fn of disposers) fn();
      disposers.length = 0;
    },
  };
}
