import type { ChartHost } from '../host.ts';
import type { GestureTarget, PointerInput } from './gestures.ts';
import { Gestures } from './gestures.ts';
import { handleKey } from './keyboard.ts';
import { handleWheel } from './wheel.ts';

/** Join the pure gesture, wheel and keyboard logic to the chart and to the DOM events on its root. */
export function attachInteraction(host: ChartHost): void {
  const root = host.root;
  const s = host.state;

  const changed = (): void => {
    host.cancelAnimation();
    host.viewChanged();
  };

  const target: GestureTarget = {
    region(x, y) {
      const l = host.layout();
      if (!l || x < 0 || y < 0 || x > l.width || y > l.height) return 'outside';
      if (y >= l.timeTop) return 'time';
      if (x >= l.plotRight) return y < l.mainTop + l.mainHeight ? 'axis' : 'outside'; // a sub pane's labels are not a handle
      return 'plot';
    },
    panBy(dx) {
      s.vp.panBy(dx);
      changed();
    },
    zoomAt(x, factor) {
      s.vp.zoomAt(x, factor);
      changed();
    },
    scaleBy(dy) {
      s.scale.scaleBy(dy);
      changed();
    },
    resetAuto() {
      s.scale.resetAuto();
      changed();
    },
    resetView() {
      s.vp.reset();
      s.scale.resetAuto();
      changed();
    },
    showCrosshair: (x, y) => host.setCrosshair({ x, y }),
    hideCrosshair: () => host.setCrosshair(null),
    now: () => (typeof performance !== 'undefined' ? performance.now() : Date.now()),
    setTimer: (fn, ms) => setTimeout(fn, ms) as unknown as number,
    clearTimer: (id) => clearTimeout(id),
  };

  const gestures = new Gestures(target);
  const local = (e: PointerEvent): PointerInput => {
    const r = root.getBoundingClientRect();
    return { id: e.pointerId, type: e.pointerType, x: e.clientX - r.left, y: e.clientY - r.top, button: e.button };
  };

  // Drawing comes first: an armed tool, or a press on a drawing, is not a pan.
  const onDown = (e: PointerEvent): void => {
    const input = local(e);
    if (host.draw.down(input) || gestures.down(input)) {
      try {
        root.setPointerCapture(e.pointerId);
      } catch {
        // A pointer that is already gone cannot be captured; the gesture still works.
      }
      root.focus({ preventScroll: true });
    }
  };
  const onMove = (e: PointerEvent): void => {
    const input = local(e);
    if (host.draw.move(input)) return;
    root.style.cursor = host.draw.cursor(input.x, input.y);
    gestures.move(input);
  };
  const onUp = (e: PointerEvent): void => {
    const input = local(e);
    if (!host.draw.up(input)) gestures.up(input);
    try {
      root.releasePointerCapture(e.pointerId);
    } catch {
      // Already released.
    }
  };
  const onCancel = (e: PointerEvent): void => {
    host.draw.cancel(local(e));
    gestures.cancel(local(e));
  };
  const onLeave = (e: PointerEvent): void => {
    if (e.pointerType !== 'touch') gestures.leave();
  };

  const onWheel = (e: WheelEvent): void => {
    const r = root.getBoundingClientRect();
    const used = handleWheel(
      { x: e.clientX - r.left, y: e.clientY - r.top, deltaX: e.deltaX, deltaY: e.deltaY, deltaMode: e.deltaMode, shiftKey: e.shiftKey },
      {
        inPlot: (x, y) => target.region(x, y) === 'plot',
        panBy: target.panBy,
        zoomAt: target.zoomAt,
      },
    );
    if (used) e.preventDefault();
  };

  const onKey = (e: KeyboardEvent): void => {
    const used =
      host.draw.key(e.key) ||
      handleKey(e, {
        barSpacing: () => s.vp.barSpacing,
        plotCentre: () => (s.vp.plotLeft + s.vp.plotRight) / 2,
        panBy: target.panBy,
        zoomAt: target.zoomAt,
        scrollToLive: () => host.scrollToLive(),
        goToOldest: () => {
          s.vp.setRightIndex(s.vp.plotWidth / s.vp.barSpacing);
          changed();
        },
        hideCrosshair: target.hideCrosshair,
        crosshairVisible: () => s.crosshair !== null,
      });
    if (used) {
      e.preventDefault();
      e.stopPropagation();
    }
  };

  const onFocus = (): void => root.style.setProperty('outline', `2px solid ${s.options.theme.accent}`);
  const onBlur = (): void => root.style.setProperty('outline', 'none');

  root.addEventListener('pointerdown', onDown as EventListener);
  root.addEventListener('pointermove', onMove as EventListener);
  root.addEventListener('pointerup', onUp as EventListener);
  root.addEventListener('pointercancel', onCancel as EventListener);
  root.addEventListener('pointerleave', onLeave as EventListener);
  root.addEventListener('wheel', onWheel as EventListener, { passive: false });
  root.addEventListener('keydown', onKey as EventListener);
  root.addEventListener('focus', onFocus);
  root.addEventListener('blur', onBlur);

  host.addDisposer(() => {
    root.removeEventListener('pointerdown', onDown as EventListener);
    root.removeEventListener('pointermove', onMove as EventListener);
    root.removeEventListener('pointerup', onUp as EventListener);
    root.removeEventListener('pointercancel', onCancel as EventListener);
    root.removeEventListener('pointerleave', onLeave as EventListener);
    root.removeEventListener('wheel', onWheel as EventListener);
    root.removeEventListener('keydown', onKey as EventListener);
    root.removeEventListener('focus', onFocus);
    root.removeEventListener('blur', onBlur);
  });
}
