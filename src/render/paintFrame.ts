import type { ChartState } from '../chartState.ts';
import { fitCanvas } from './canvas.ts';
import { drawCrosshair } from './drawCrosshair.ts';
import { drawDrawings } from './drawDrawings.ts';
import { drawLastPrice, PULSE_MS } from './drawLastPrice.ts';
import { drawMain } from './drawMain.ts';
import type { Frame } from './frame.ts';
import { buildFrame } from './frameBuilder.ts';
import type { Flags } from './scheduler.ts';

export interface PaintTarget {
  mainCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  dpr(): number;
  /** Called with each finished frame (the crosshair needs the latest layout). */
  frameBuilt(frame: Frame): void;
  /** Called after drawing: emit liveChange and needMore. */
  afterDraw(): void;
}

/**
 * Draw one frame. The main layer is redrawn only when flagged (or while something animates); the
 * overlay (crosshair, last price, pulse) is cheap and always redrawn. Returns true while an
 * animation is running so the scheduler asks for another frame.
 */
export function paintFrame(s: ChartState, t: PaintTarget, flags: Flags, now: number): boolean {
  if (s.width <= 0 || s.height <= 0) return false;
  const mainCtx = fitCanvas(t.mainCanvas, s.width, s.height, t.dpr());
  const built = buildFrame(s, mainCtx, now);
  t.frameBuilt(built.frame);
  if (flags.main || built.animating || built.relayout) drawMain(mainCtx, built.frame);
  const overlayCtx = fitCanvas(t.overlayCanvas, s.width, s.height, t.dpr());
  overlayCtx.clearRect(0, 0, s.width, s.height);
  s.pulses = s.pulses.filter((p) => now - p < PULSE_MS);
  if (s.series.count > 0) drawDrawings(overlayCtx, built.frame, { drawings: s.drawings, state: s.draw });
  if (s.series.forming) {
    drawLastPrice(overlayCtx, built.frame, {
      close: s.closeTween.value(now),
      wallNow: s.options.now(),
      animNow: now,
      pulses: s.pulses,
      reducedMotion: s.options.reducedMotion,
    });
  }
  if (s.crosshair) drawCrosshair(overlayCtx, built.frame, s.crosshair);
  t.afterDraw();
  return built.animating || built.relayout || s.pulses.length > 0;
}
