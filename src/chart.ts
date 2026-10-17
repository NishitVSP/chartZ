import type { Chart, ChartEvents, ChartOptions, IndicatorSpec, Marker, PriceLine } from './core/types.ts';
import { createDrawApi } from './drawApi.ts';
import { Emitter } from './core/emitter.ts';
import { buildDom } from './dom/root.ts';
import { watchEnvironment } from './dom/environment.ts';
import { syncLegend } from './dom/legendSync.ts';
import type { ChartHost } from './host.ts';
import { createHost } from './host.ts';
import { createState, resolveOptions } from './chartState.ts';
import type { Frame } from './render/frame.ts';
import { CLOSE_TWEEN_MS } from './render/frameBuilder.ts';
import { paintFrame } from './render/paintFrame.ts';
import { Scheduler } from './render/scheduler.ts';

export type { ChartHost } from './host.ts';

export interface ChartCore {
  chart: Chart;
  host: ChartHost;
}

const perf = (): number => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/** Builds the chart without gestures; `createChart` adds them. */
export function createChartCore(container: HTMLElement, options: ChartOptions): ChartCore {
  const doc = container.ownerDocument;
  const s = createState(resolveOptions(options));
  const events = new Emitter<ChartEvents>();
  let destroyed = false;
  let lastFrame: Frame | null = null;

  const { root, mainCanvas, overlayCanvas, legend } = buildDom(doc, s.options.theme);
  container.appendChild(root);

  const applyAria = (): void => root.setAttribute('aria-label', s.options.ariaLabel);
  const applyFocusRing = (): void => {
    root.style.setProperty('--zc-focus', s.options.theme.accent);
  };
  applyAria();
  applyFocusRing();

  const updateLegend = (): void => syncLegend(s, legend);

  const checkEvents = (): void => {
    const live = s.vp.atLive();
    if (live !== s.lastLive) {
      s.lastLive = live;
      events.emit('liveChange', live);
    }
    if (s.series.count > 0 && s.moreGate.check(s.vp.leftIndex(), s.series.hasMore)) {
      events.emit('needMore', s.series.timeAt(0));
    }
  };

  const draw = (flags: { main: boolean; overlay: boolean }, now: number): boolean => {
    if (destroyed) return false;
    return paintFrame(
      s,
      {
        mainCanvas,
        overlayCanvas,
        dpr: () => env.dpr(),
        frameBuilt: (f) => {
          lastFrame = f;
        },
        afterDraw: checkEvents,
      },
      flags,
      now,
    );
  };

  const scheduler = new Scheduler(draw);
  const invalidate = (layer: 'main' | 'overlay'): void => scheduler.invalidate(layer);
  const invalidateAll = (): void => {
    invalidate('main');
    invalidate('overlay');
  };

  const resize = (): void => {
    const r = container.getBoundingClientRect();
    s.width = Math.max(0, Math.floor(r.width));
    s.height = Math.max(0, Math.floor(r.height));
    invalidateAll();
  };
  resize();
  const env = watchEnvironment(container, doc, {
    resize,
    densityChanged: invalidateAll,
    second: () => {
      if (s.series.forming) invalidate('overlay');
    },
    visible: invalidateAll,
  });

  const animNow = perf;

  const drawApi = createDrawApi({
    s,
    root,
    events,
    invalidate,
    lastFrame: () => lastFrame,
    now: animNow,
    isDestroyed: () => destroyed,
  });

  const chart: Chart = {
    setData(closed, forming, hasMore) {
      if (destroyed) return;
      const hadData = s.series.count > 0;
      const wasLive = !hadData || s.vp.atLive();
      const edge = Math.round(s.vp.rightIndex);
      const frac = s.vp.rightIndex - edge;
      const keepT = hadData && !wasLive ? s.series.timeAt(Math.min(edge, s.series.lastIndex())) : null;
      s.series.setData(closed, forming, hasMore);
      s.haBars.rebuild();
      s.indicators.rebuild(s.series);
      s.vp.setLastIndex(s.series.lastIndex());
      s.moreGate.clear();
      s.closeTween.jump(forming ? forming.c : 0);
      s.rightAnimating = false;
      if (keepT !== null) {
        const i = s.series.indexAtTime(keepT);
        if (i >= 0 && s.series.timeAt(i) === keepT) s.vp.setRightIndex(i + frac);
        else s.vp.goLive();
      } else {
        s.vp.goLive();
      }
      s.rangeReady = false;
      updateLegend();
      invalidateAll();
    },

    prependData(older, hasMore) {
      if (destroyed) return;
      const added = s.series.prependData(older, hasMore);
      if (added > 0) {
        s.vp.onPrepend(added);
        s.haBars.rebuild();
        s.indicators.rebuild(s.series);
      }
      s.moreGate.clear();
      updateLegend();
      invalidateAll();
    },

    replaceClosed(candles) {
      if (destroyed) return;
      if (s.series.replaceClosed(candles) > 0) {
        s.haBars.rebuild();
        s.indicators.rebuild(s.series);
        updateLegend();
        invalidateAll();
      }
    },

    applyTick(price, time) {
      if (destroyed) return;
      const r = s.series.applyTick(price, time, s.options.intervalMs, s.options.tzOffsetMs);
      if (r.kind === 'ignored') return;
      s.indicators.onTick(s.series, r);
      const t = animNow();
      if (r.kind === 'updated') {
        s.closeTween.set(price, t, s.options.reducedMotion ? 0 : CLOSE_TWEEN_MS);
      } else {
        if (r.kind === 'closed' && r.shifted > 0) s.vp.onShift(r.shifted);
        s.vp.onAppend(s.series.lastIndex());
        s.closeTween.jump(price);
        s.haBars.rebuild();
      }
      s.haBars.refreshForming();
      if (!s.options.reducedMotion && (s.options.type === 'line' || s.options.type === 'area')) {
        s.pulses.push(t);
        if (s.pulses.length > 8) s.pulses.shift();
      }
      if (r.kind === 'closed') events.emit('candleClosed', r.closed);
      if (!s.crosshair) updateLegend();
      invalidateAll();
    },

    setOptions(patch) {
      if (destroyed) return;
      const next = resolveOptions({ ...s.options, ...patch, labels: { ...s.options.labels, ...patch.labels } });
      s.options = next;
      s.haBars.rebuild();
      legend.applyTheme(next.theme);
      applyAria();
      applyFocusRing();
      s.textWidths.clear();
      s.rangeReady = false;
      updateLegend();
      invalidateAll();
    },

    setPriceLines(lines: readonly PriceLine[]) {
      if (destroyed) return;
      s.lines = lines.slice();
      invalidate('main');
    },

    setMarkers(markers: readonly Marker[]) {
      if (destroyed) return;
      s.markers = markers.slice();
      updateLegend();
      invalidate('main');
    },

    setIndicators(specs: readonly IndicatorSpec[]) {
      if (destroyed) return;
      s.indicators.setSpecs(specs, s.series);
      s.rangeReady = false;
      updateLegend();
      invalidateAll();
    },

    ...drawApi.methods,

    scrollToLive() {
      host.scrollToLive();
    },

    fitAll() {
      if (destroyed) return;
      s.vp.fitAll();
      s.rightAnimating = false;
      invalidateAll();
    },

    on(event, listener) {
      return events.on(event, listener);
    },

    destroy() {
      if (destroyed) return;
      destroyed = true;
      scheduler.stop();
      env.dispose();
      events.clear();
      host.dispose();
      root.remove();
    },
  };

  const host = createHost({
    root,
    state: s,
    draw: drawApi.controller,
    events,
    invalidate,
    invalidateAll,
    updateLegend,
    isDestroyed: () => destroyed,
    lastFrame: () => lastFrame,
    now: animNow,
  });

  return { chart, host };
}
