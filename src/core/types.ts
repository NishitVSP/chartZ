/** Epoch milliseconds. A candle's `t` is its slot start. */
export type Time = number;
export interface Candle {
  t: Time;
  o: number;
  h: number;
  l: number;
  c: number;
}

export type ChartType = 'candles' | 'line' | 'area' | 'heikinAshi';
export type CandleStyle = 'hollowUp' | 'filled';

export interface ChartTheme {
  background: string;
  text: string;
  textMuted: string;
  grid: string;
  up: string;
  down: string;
  line: string;
  areaTop: string;
  areaBottom: string;
  crosshair: string;
  accent: string;
  accentText: string;
  fontFamily: string;
  fontSize: number;
}

export interface ChartLabels {
  open: string;
  high: string;
  low: string;
  close: string;
  change: string;
  noData: string;
  heikinAshi: string;
}

export interface ChartOptions {
  intervalMs: number;
  tzOffsetMs: number;
  priceDecimals: number;
  minMove?: number;
  type?: ChartType;
  candleStyle?: CandleStyle;
  theme: ChartTheme;
  labels?: Partial<ChartLabels>;
  locale?: string;
  now?: () => Time;
  reducedMotion?: boolean;
  ariaLabel?: string;
}

export interface PriceLine {
  id: string;
  price: number;
  label: string;
  color: string;
  style?: 'solid' | 'dashed' | 'dotted';
}

export interface Marker {
  id: string;
  t: Time;
  price: number;
  kind: 'buy' | 'sell';
  label?: string;
  tooltip?: string;
}

import type { Drawing, DrawingTool } from './drawings.ts';

export type { Drawing, DrawingKind, DrawingTool, Point } from './drawings.ts';

export type IndicatorSpec =
  | { id: string; type: 'sma'; period: number; color: string }
  | { id: string; type: 'ema'; period: number; color: string }
  | { id: string; type: 'bollinger'; period: number; stdDev: number; color: string }
  | { id: string; type: 'rsi'; period: number; color: string }
  | { id: string; type: 'macd'; fast: number; slow: number; signal: number; color: string; signalColor: string };

export interface ChartEvents {
  /** The user scrolled near the oldest loaded candle; load more and call prependData. */
  needMore: (oldest: Time) => void;
  /** A slot ended on the live side (the forming candle became closed). */
  candleClosed: (candle: Candle) => void;
  /** The view left or returned to the live edge. */
  liveChange: (atLive: boolean) => void;
  /** The candle under the crosshair, or null when the crosshair hides. */
  crosshair: (candle: Candle | null) => void;
  /** A drawing was made, moved, recoloured, re-worded or deleted (not while it is still being dragged). */
  drawingsChange: (drawings: readonly Drawing[]) => void;
  /** The picked drawing changed (its id), or nothing is picked (null). */
  selectionChange: (id: string | null) => void;
  /** How far the trader is into drawing, or null when no tool is armed. */
  drawProgress: (info: { tool: DrawingTool; placed: number; needed: number } | null) => void;
  /** A note was just made or double-tapped: ask for its words, then `updateDrawing(id, { text })`. */
  drawingEdit: (drawing: Drawing) => void;
}

export interface Chart {
  /** Replace everything: closed candles (oldest first), the forming one, and whether older ones exist. */
  setData(closed: readonly Candle[], forming: Candle | null, hasMore: boolean): void;
  /** Older candles from paging back. Keeps the view still. */
  prependData(older: readonly Candle[], hasMore: boolean): void;
  /** Overwrite closed candles that have the same t (server reconciliation). Unknown t are ignored. */
  replaceClosed(candles: readonly Candle[]): void;
  /** A live price at (server) time `time`. */
  applyTick(price: number, time: Time): void;
  setOptions(patch: Partial<ChartOptions>): void;
  setPriceLines(lines: readonly PriceLine[]): void;
  setMarkers(markers: readonly Marker[]): void;
  /** The indicators to show. Diffed by `id`: one that is unchanged keeps its state. */
  setIndicators(specs: readonly IndicatorSpec[]): void;
  /** Arm a drawing tool (the next taps place its points), or null for none. */
  setDrawingTool(tool: DrawingTool | null): void;
  /** Put a saved list on the chart (a new contract, or a restored page). Replaces what is there; emits nothing. */
  setDrawings(drawings: readonly Drawing[]): void;
  getDrawings(): Drawing[];
  /** Change a drawing's words (a note) or colour. */
  updateDrawing(id: string, patch: { text?: string; color?: string }): void;
  /** Remove the picked drawing. */
  deleteSelected(): void;
  clearDrawings(): void;
  /** The colour of the next drawing, and of the picked one. */
  setDrawingColor(color: string): void;
  scrollToLive(): void;
  /** Fit every loaded candle into view. */
  fitAll(): void;
  on<E extends keyof ChartEvents>(event: E, listener: ChartEvents[E]): () => void;
  destroy(): void;
}
