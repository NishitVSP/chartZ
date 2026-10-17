export interface KeyInput {
  key: string;
  shiftKey: boolean;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
}

export interface KeyTarget {
  barSpacing(): number;
  plotCentre(): number;
  panBy(dxPx: number): void;
  zoomAt(x: number, factor: number): void;
  scrollToLive(): void;
  goToOldest(): void;
  hideCrosshair(): void;
  crosshairVisible(): boolean;
}

export const KEY_ZOOM = 1.25;

/**
 * Arrow keys pan (shift: 10 bars), + / = zoom in, - zoom out, End goes live, Home goes to the oldest
 * loaded candle, Escape hides the crosshair (when one is showing). No letter keys: the Terminal uses those globally.
 * Returns true when the key was handled (the caller then stops it). Browser shortcuts such as
 * ctrl-plus are left alone.
 */
export function handleKey(k: KeyInput, t: KeyTarget): boolean {
  if (k.ctrlKey || k.metaKey || k.altKey) return false;
  switch (k.key) {
    case 'ArrowLeft':
      t.panBy(t.barSpacing() * (k.shiftKey ? 10 : 1));
      return true;
    case 'ArrowRight':
      t.panBy(-t.barSpacing() * (k.shiftKey ? 10 : 1));
      return true;
    case '+':
    case '=':
      t.zoomAt(t.plotCentre(), KEY_ZOOM);
      return true;
    case '-':
    case '_':
      t.zoomAt(t.plotCentre(), 1 / KEY_ZOOM);
      return true;
    case 'End':
      t.scrollToLive();
      return true;
    case 'Home':
      t.goToOldest();
      return true;
    case 'Escape':
      // Only when there is a crosshair to hide; otherwise Escape belongs to whatever holds the chart (a dialog).
      if (!t.crosshairVisible()) return false;
      t.hideCrosshair();
      return true;
    default:
      return false;
  }
}
