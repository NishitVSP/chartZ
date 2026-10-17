import { CandleSeries } from './core/series.ts';
import { PriceScale } from './core/priceScale.ts';
import type { Drawing } from './core/drawings.ts';
import { IndicatorSet } from './core/indicatorSet.ts';
import { createDrawState } from './draw/controller.ts';
import type { DrawState } from './draw/controller.ts';
import { MoreGate, Viewport } from './core/viewport.ts';
import type { ChartLabels, ChartOptions, Marker, PriceLine } from './core/types.ts';
import { HeikinBars, SeriesBars } from './render/bars.ts';
import type { CrosshairInput } from './render/drawCrosshair.ts';
import { Tween } from './render/tween.ts';

export const DEFAULT_LABELS: ChartLabels = {
  open: 'O',
  high: 'H',
  low: 'L',
  close: 'C',
  change: 'Change',
  noData: 'No data yet',
  heikinAshi: 'Heikin-Ashi (smoothed)',
};

/** Options with every default filled in. */
export interface ResolvedOptions extends Required<Omit<ChartOptions, 'labels' | 'ariaLabel' | 'now' | 'reducedMotion'>> {
  labels: ChartLabels;
  ariaLabel: string;
  now: () => number;
  reducedMotion: boolean;
}

export function resolveOptions(o: ChartOptions): ResolvedOptions {
  return {
    intervalMs: o.intervalMs,
    tzOffsetMs: o.tzOffsetMs,
    priceDecimals: o.priceDecimals,
    minMove: o.minMove ?? 10 ** -o.priceDecimals,
    type: o.type ?? 'candles',
    candleStyle: o.candleStyle ?? 'hollowUp',
    theme: o.theme,
    labels: { ...DEFAULT_LABELS, ...o.labels },
    locale: o.locale ?? 'en-IN',
    now: o.now ?? (() => Date.now()),
    reducedMotion:
      o.reducedMotion ??
      (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches),
    ariaLabel: o.ariaLabel ?? 'Price chart',
  };
}

/** Everything the chart remembers. */
export interface ChartState {
  options: ResolvedOptions;
  series: CandleSeries;
  vp: Viewport;
  scale: PriceScale;
  plainBars: SeriesBars;
  haBars: HeikinBars;
  moreGate: MoreGate;
  lines: readonly PriceLine[];
  markers: readonly Marker[];
  indicators: IndicatorSet;
  drawings: Drawing[];
  draw: DrawState;
  rangeMin: Tween;
  rangeMax: Tween;
  rangeReady: boolean;
  closeTween: Tween;
  rightTween: Tween;
  rightAnimating: boolean;
  axisWidth: number;
  textWidths: Map<string, number>;
  width: number;
  height: number;
  crosshair: CrosshairInput | null;
  pulses: number[];
  lastLive: boolean;
  lastCrosshairTime: number | null;
}

export function createState(options: ResolvedOptions): ChartState {
  const series = new CandleSeries();
  return {
    options,
    series,
    vp: new Viewport(),
    scale: new PriceScale(),
    plainBars: new SeriesBars(series),
    haBars: new HeikinBars(series),
    moreGate: new MoreGate(),
    lines: [],
    markers: [],
    indicators: new IndicatorSet(),
    drawings: [],
    draw: createDrawState(options.theme.accent),
    rangeMin: new Tween(0),
    rangeMax: new Tween(1),
    rangeReady: false,
    closeTween: new Tween(0),
    rightTween: new Tween(0),
    rightAnimating: false,
    axisWidth: 0,
    textWidths: new Map(),
    width: 0,
    height: 0,
    crosshair: null,
    pulses: [],
    lastLive: true,
    lastCrosshairTime: null,
  };
}
