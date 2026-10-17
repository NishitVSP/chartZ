export interface WheelInput {
  x: number; // CSS pixels inside the chart
  deltaX: number;
  deltaY: number;
  deltaMode: number; // 0 pixels, 1 lines, 2 pages
  shiftKey: boolean;
}

export interface WheelTarget {
  inPlot(x: number, y: number): boolean;
  panBy(dxPx: number): void;
  zoomAt(x: number, factor: number): void;
}

const toPixels = (d: number, mode: number): number => (mode === 1 ? d * 16 : mode === 2 ? d * 100 : d);

/**
 * Wheel and trackpad. Zoom by `exp(-deltaY * 0.002)` anchored at the pointer (a trackpad pinch arrives
 * as a ctrl-wheel and zooms the same way); shift-wheel and sideways scrolling pan. Returns true when the
 * chart used the event, so the caller calls preventDefault only then.
 */
export function handleWheel(w: WheelInput & { y: number }, t: WheelTarget): boolean {
  if (!t.inPlot(w.x, w.y)) return false;
  const dx = toPixels(w.deltaX, w.deltaMode);
  const dy = toPixels(w.deltaY, w.deltaMode);
  if (w.shiftKey || Math.abs(dx) > Math.abs(dy)) {
    const d = w.shiftKey && dx === 0 ? dy : dx;
    if (d === 0) return false;
    t.panBy(-d);
    return true;
  }
  if (dy === 0) return false;
  t.zoomAt(w.x, Math.exp(-dy * 0.002));
  return true;
}
