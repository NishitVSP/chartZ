import type { CandleSeries } from '../core/series.ts';
import type { PriceRange, PriceScale } from '../core/priceScale.ts';
import type { TimeLabel } from '../core/timeLabels.ts';
import type { CandleStyle, ChartTheme, ChartType, Marker, PriceLine } from '../core/types.ts';
import type { Viewport } from '../core/viewport.ts';
import type { IndicatorEntry } from '../core/indicatorSet.ts';
import type { SubPane } from './indicatorFrame.ts';

export type Ctx = CanvasRenderingContext2D;

export interface Ohlc {
  o: number;
  h: number;
  l: number;
  c: number;
}

/** What the drawing code reads. `at` fills `out` so a frame allocates nothing per candle. */
export interface BarSource {
  at(i: number, out: Ohlc): void;
}

export interface Layout {
  width: number;
  height: number;
  plotLeft: number;
  plotRight: number;
  mainTop: number;
  mainHeight: number;
  axisWidth: number;
  timeTop: number;
  timeHeight: number;
  subs: { top: number; height: number }[];
}

/** Everything one frame needs, computed once and shared by the main and overlay layers. */
export interface Frame {
  theme: ChartTheme;
  layout: Layout;
  vp: Viewport;
  scale: PriceScale;
  series: CandleSeries;
  source: BarSource;
  type: ChartType;
  candleStyle: CandleStyle;
  range: PriceRange;
  ticks: number[];
  timeLabels: TimeLabel[];
  lines: readonly PriceLine[];
  markers: readonly Marker[];
  /** Indicators drawn over the candles, and the sub panes under them. */
  overlays: readonly IndicatorEntry[];
  subs: readonly SubPane[];
  fmt: (v: number) => string;
  font: string;
  noDataText: string;
  intervalMs: number;
  tzOffsetMs: number;
}

export const TAG_PAD_X = 6;
export const TAG_HEIGHT = 18;

export function fontOf(theme: ChartTheme): string {
  return `500 ${theme.fontSize}px ${theme.fontFamily}`;
}
