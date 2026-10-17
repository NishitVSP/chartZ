export const LIVE_MARGIN = 3;
export const MIN_BAR_SPACING = 2;
export const MAX_BAR_SPACING = 48;
export const DEFAULT_BAR_SPACING = 8;
/** The left edge this close to the oldest loaded candle asks for more history. */
export const NEED_MORE_BARS = 50;

const clampSpacing = (v: number): number => Math.min(MAX_BAR_SPACING, Math.max(MIN_BAR_SPACING, v));

/**
 * The horizontal model. Every candle takes one slot of `barSpacing` pixels whatever its time, so a
 * gap in time shows as two neighbouring candles, not as empty space.
 */
export class Viewport {
  barSpacing = DEFAULT_BAR_SPACING;
  /** Logical index (float) at the plot's right edge. */
  rightIndex = 0;
  plotLeft = 0;
  plotRight = 0;
  private last = -1;

  get plotWidth(): number {
    return this.plotRight - this.plotLeft;
  }

  get lastIndex(): number {
    return this.last;
  }

  setPlot(left: number, right: number): void {
    this.plotLeft = left;
    this.plotRight = Math.max(left, right);
    this.rightIndex = this.clampRight(this.rightIndex);
  }

  /** Set the index of the last candle without moving the view (used by setData; the caller decides where to look). */
  setLastIndex(lastIndex: number): void {
    this.last = lastIndex;
  }

  /** x of the centre of bar `i`. */
  x(i: number): number {
    return this.plotRight - (this.rightIndex - i) * this.barSpacing;
  }

  /** The float index under pixel `x`. Use Math.round for the bar under it. */
  indexAt(x: number): number {
    return this.rightIndex - (this.plotRight - x) / this.barSpacing;
  }

  /** Indices to draw: [first, last], or null when there is nothing. */
  visibleRange(): { from: number; to: number } | null {
    if (this.last < 0) return null;
    const from = Math.max(0, Math.floor(this.indexAt(this.plotLeft)) - 1);
    const to = Math.min(this.last, Math.ceil(this.rightIndex));
    return from > to ? null : { from, to };
  }

  liveRightIndex(): number {
    return this.last + LIVE_MARGIN;
  }

  atLive(): boolean {
    return this.rightIndex >= this.last + LIVE_MARGIN - 0.5;
  }

  panBy(dxPx: number): void {
    this.rightIndex = this.clampRight(this.rightIndex - dxPx / this.barSpacing);
  }

  setRightIndex(v: number): void {
    this.rightIndex = this.clampRight(v);
  }

  /** Zoom by factor `f` keeping the bar under pixel `x` where it is. A live view stays live. */
  zoomAt(x: number, f: number): void {
    const wasLive = this.atLive();
    const a = this.indexAt(x);
    this.barSpacing = clampSpacing(this.barSpacing * f);
    this.rightIndex = wasLive ? this.liveRightIndex() : a + (this.plotRight - x) / this.barSpacing;
    this.rightIndex = this.clampRight(this.rightIndex);
  }

  setBarSpacing(v: number): void {
    this.barSpacing = clampSpacing(v);
    this.rightIndex = this.clampRight(this.rightIndex);
  }

  /** A candle was added at the end. A live view follows the market. */
  onAppend(newLastIndex: number): void {
    const wasLive = this.atLive();
    const grew = newLastIndex - this.last;
    this.last = newLastIndex;
    if (wasLive && grew > 0) this.rightIndex += grew;
  }

  /** `k` older candles were added at the front: nothing moves on screen. */
  onPrepend(k: number): void {
    this.last += k;
    this.rightIndex += k;
  }

  /** `k` oldest candles were trimmed from the front: nothing moves on screen. */
  onShift(k: number): void {
    this.last -= k;
    this.rightIndex -= k;
  }

  goLive(): void {
    this.rightIndex = this.clampRight(this.liveRightIndex());
  }

  /** Default spacing and live. */
  reset(): void {
    this.barSpacing = DEFAULT_BAR_SPACING;
    this.goLive();
  }

  /** Fit every loaded candle into the plot, then go live. */
  fitAll(): void {
    this.barSpacing = clampSpacing(this.plotWidth / (this.last + 1 + LIVE_MARGIN));
    this.goLive();
  }

  /** The index at the left edge of the plot. */
  leftIndex(): number {
    return this.indexAt(this.plotLeft);
  }

  private clampRight(v: number): number {
    if (this.last < 0) return 0;
    const min = Math.min(4, this.last);
    const futureBars = Math.max(LIVE_MARGIN, this.plotWidth / this.barSpacing / 2);
    const max = this.last + futureBars;
    return Math.min(max, Math.max(min, v));
  }
}

/** Fires `needMore` once per approach: after it fires it stays quiet until `clear()` (new data arrived). */
export class MoreGate {
  private pending = false;

  /** True exactly when the app should be asked for older candles now. */
  check(leftIndex: number, hasMore: boolean): boolean {
    if (!hasMore || this.pending || leftIndex > NEED_MORE_BARS) return false;
    this.pending = true;
    return true;
  }

  clear(): void {
    this.pending = false;
  }
}
