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

export type IndicatorSpec =
  | { id: string; type: 'sma'; period: number; color: string }
  | { id: string; type: 'ema'; period: number; color: string }
  | { id: string; type: 'bollinger'; period: number; stdDev: number; color: string }
  | { id: string; type: 'rsi'; period: number; color: string }
  | { id: string; type: 'macd'; fast: number; slow: number; signal: number; color: string; signalColor: string };
