import { autoRange, axisTicks } from '../core/priceScale.ts';
import { priceFormatter } from '../core/format.ts';
import { INTERVAL_MS } from '../core/time.ts';
import { pickTimeLabels } from '../core/timeLabels.ts';
import type { ChartState } from '../chartState.ts';
import type { BarSource, Ctx, Frame, Ohlc } from './frame.ts';
import { fontOf } from './frame.ts';
import { buildSubPanes, mainExtremes } from './indicatorFrame.ts';
import { computeLayout } from './layout.ts';

export const RANGE_TWEEN_MS = 150;
export const CLOSE_TWEEN_MS = 180;
export const SCROLL_TWEEN_MS = 250;

const bar: Ohlc = { o: 0, h: 0, l: 0, c: 0 };

export function sourceOf(s: ChartState): BarSource {
  return s.options.type === 'heikinAshi' ? s.haBars : s.plainBars;
}

function extremes(src: BarSource, from: number, to: number): { min: number; max: number } {
  let min = Infinity;
  let max = -Infinity;
  for (let i = from; i <= to; i++) {
    src.at(i, bar);
    if (bar.l < min) min = bar.l;
    if (bar.h > max) max = bar.h;
  }
  return { min, max };
}

function textWidth(s: ChartState, ctx: Ctx, text: string): number {
  let w = s.textWidths.get(text);
  if (w === undefined) {
    w = ctx.measureText(text).width;
    if (s.textWidths.size > 500) s.textWidths.clear();
    s.textWidths.set(text, w);
  }
  return w;
}

export interface Built {
  frame: Frame;
  /** True while a tween is still running: the scheduler asks for another frame. */
  animating: boolean;
  /** True when the axis width changed, so this frame was drawn with a stale plot width. */
  relayout: boolean;
}

/** Compute everything one frame draws: layout, tweens, price range, ticks, time labels. */
export function buildFrame(s: ChartState, ctx: Ctx, animNow: number): Built {
  const o = s.options;
  const theme = o.theme;
  const reduced = o.reducedMotion;
  const font = fontOf(theme);
  const layout = computeLayout(s.width, s.height, s.axisWidth, s.indicators.subCount);
  s.vp.setPlot(layout.plotLeft, layout.plotRight);
  s.scale.setPane(layout.mainTop, layout.mainHeight);

  let animating = false;

  if (s.rightAnimating) {
    s.vp.setRightIndex(s.rightTween.value(animNow));
    if (s.rightTween.active(animNow)) animating = true;
    else s.rightAnimating = false;
  }

  const src = sourceOf(s);
  s.plainBars.drawnClose = s.series.forming ? s.closeTween.value(animNow) : null;
  if (s.closeTween.active(animNow)) animating = true;

  const vis = s.vp.visibleRange();
  const overlays = s.indicators.main();
  if (s.scale.manual) {
    s.rangeMin.jump(s.scale.min);
    s.rangeMax.jump(s.scale.max);
  } else if (vis) {
    const bars = extremes(src, vis.from, vis.to);
    const ind = mainExtremes(overlays, vis.from, vis.to);
    if (ind) {
      bars.min = Math.min(bars.min, ind.min);
      bars.max = Math.max(bars.max, ind.max);
    }
    const target = autoRange(bars, [], s.lines, o.minMove);
    if (!s.rangeReady || reduced) {
      s.rangeMin.jump(target.min);
      s.rangeMax.jump(target.max);
      s.rangeReady = true;
    } else {
      s.rangeMin.set(target.min, animNow, RANGE_TWEEN_MS);
      s.rangeMax.set(target.max, animNow, RANGE_TWEEN_MS);
    }
  }
  if (s.rangeMin.active(animNow) || s.rangeMax.active(animNow)) animating = true;
  const range = { min: s.rangeMin.value(animNow), max: s.rangeMax.value(animNow) };
  s.scale.setRange(range);

  const ticks = axisTicks(range, layout.mainHeight, o.minMove);
  const fmt = priceFormatter(o.priceDecimals, o.locale);
  ctx.font = font;
  let widest = 0;
  for (const p of ticks) widest = Math.max(widest, textWidth(s, ctx, fmt(p)));
  if (s.series.forming) {
    widest = Math.max(widest, textWidth(s, ctx, fmt(s.series.forming.c)));
    // The countdown under the last price: `0:42`, or `2:14:05` once an hour or more is left.
    widest = Math.max(widest, textWidth(s, ctx, o.intervalMs >= INTERVAL_MS['1h'] ? '00:00:00' : '0:00'));
  }
  const wanted = Math.ceil(widest) + 12;
  const relayout = wanted > s.axisWidth || wanted < s.axisWidth - 8;
  if (relayout) s.axisWidth = wanted;

  const labelBars = [];
  if (vis) {
    for (let i = vis.from; i <= vis.to; i++) labelBars.push({ t: s.series.timeAt(i), x: s.vp.x(i) });
  }
  const prevT = vis && vis.from > 0 ? s.series.timeAt(vis.from - 1) : null;
  const timeLabels = pickTimeLabels(labelBars, prevT, o.intervalMs, o.tzOffsetMs);

  const frame: Frame = {
    theme,
    layout,
    vp: s.vp,
    scale: s.scale,
    series: s.series,
    source: src,
    type: o.type,
    candleStyle: o.candleStyle,
    range,
    ticks,
    timeLabels,
    lines: s.lines,
    markers: s.markers,
    overlays,
    subs: vis ? buildSubPanes(s.indicators.subs(), layout, vis.from, vis.to) : [],
    fmt,
    font,
    noDataText: o.labels.noData,
    intervalMs: o.intervalMs,
    tzOffsetMs: o.tzOffsetMs,
  };
  return { frame, animating, relayout };
}
