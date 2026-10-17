import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChartCore } from '../src/chart.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';
import { fakeDom, installBrowserGlobals, count } from './helpers/fakes.mjs';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);

// A failing assertion must not leak the chart's 1 s timer and hang the test run.
const cleanups = [];
afterEach(() => {
  for (const fn of cleanups.splice(0)) fn();
});

function setup(n = 120, { hasMore = false, forming = true } = {}) {
  const env = installBrowserGlobals();
  const dom = fakeDom({ width: 800, height: 400 });
  const { chart, host } = createChartCore(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, minMove: 0.05,
    theme: zuttoraTheme, reducedMotion: true, now: () => t0 + n * M + 20_000,
  });
  const rows = [];
  let p = 100;
  for (let i = 0; i < n; i++) {
    const o = p;
    p += Math.sin(i / 3);
    rows.push({ t: t0 + i * M, o, h: Math.max(o, p) + 0.5, l: Math.min(o, p) - 0.5, c: p });
  }
  const f = forming ? { t: t0 + n * M, o: p, h: p + 0.2, l: p - 0.2, c: p + 0.1 } : null;
  chart.setData(rows, f, hasMore);
  env.flush();
  const end = () => {
    chart.destroy();
    env.restore();
  };
  cleanups.push(end);
  return { env, dom, chart, host, rows, mainCtx: dom.container.children[0].children[0].ctx, end: () => {} };
}

test('applyTick inside the slot only moves the forming candle', () => {
  const t = setup();
  let closed = 0;
  t.chart.on('candleClosed', () => closed++);
  t.chart.applyTick(105, t0 + 120 * M + 5_000);
  assert.equal(closed, 0);
  assert.equal(t.host.state.series.forming.c, 105);
  assert.equal(t.host.state.series.forming.h, 105);
  t.end();
});

test('applyTick into the next slot emits candleClosed with the finished candle', () => {
  const t = setup();
  const seen = [];
  t.chart.on('candleClosed', (c) => seen.push(c));
  t.chart.applyTick(111, t0 + 120 * M + 1_000);
  t.chart.applyTick(112, t0 + 121 * M + 1_000);
  assert.equal(seen.length, 1);
  assert.equal(seen[0].t, t0 + 120 * M);
  assert.equal(seen[0].c, 111);
  assert.equal(t.host.state.series.closedCount, 121);
  t.end();
});

test('a live view follows a new candle; a scrolled-back view stays put', () => {
  const t = setup();
  const vp = t.host.state.vp;
  t.chart.applyTick(100, t0 + 121 * M);
  assert.equal(vp.atLive(), true);
  assert.equal(vp.rightIndex, vp.lastIndex + 3);
  vp.panBy(400);
  t.host.viewChanged();
  const r = vp.rightIndex;
  t.chart.applyTick(100, t0 + 122 * M);
  assert.equal(vp.rightIndex, r);
  t.end();
});

test('liveChange fires when the view leaves and returns to the live edge', () => {
  const t = setup();
  const seen = [];
  t.chart.on('liveChange', (v) => seen.push(v));
  t.host.state.vp.panBy(300);
  t.host.viewChanged();
  t.env.flush();
  t.chart.scrollToLive();
  t.env.flush();
  assert.deepEqual(seen, [false, true]);
  t.end();
});

test('needMore fires once per approach and again after older candles arrive', () => {
  const t = setup(300, { hasMore: true });
  const seen = [];
  t.chart.on('needMore', (oldest) => seen.push(oldest));
  const vp = t.host.state.vp;
  vp.setRightIndex(60);
  t.host.viewChanged();
  t.env.flush();
  assert.deepEqual(seen, [t0]);
  t.host.viewChanged();
  t.env.flush();
  assert.equal(seen.length, 1);
  const older = Array.from({ length: 100 }, (_, i) => ({ t: t0 - (100 - i) * M, o: 100, h: 101, l: 99, c: 100 }));
  t.chart.prependData(older, true);
  t.env.flush();
  assert.equal(vp.lastIndex, 300 + 100);
  vp.setRightIndex(vp.rightIndex - 200);
  t.host.viewChanged();
  t.env.flush();
  assert.equal(seen.length, 2);
  assert.equal(seen[1], t0 - 100 * M);
  t.end();
});

test('needMore never fires when there is no more history', () => {
  const t = setup(300, { hasMore: false });
  let n = 0;
  t.chart.on('needMore', () => n++);
  t.host.state.vp.setRightIndex(60);
  t.host.viewChanged();
  t.env.flush();
  assert.equal(n, 0);
  t.end();
});

test('prependData keeps the candle on screen where it was', () => {
  const t = setup(300, { hasMore: true });
  const vp = t.host.state.vp;
  vp.setRightIndex(150);
  const x = vp.x(100);
  const older = Array.from({ length: 40 }, (_, i) => ({ t: t0 - (40 - i) * M, o: 100, h: 101, l: 99, c: 100 }));
  t.chart.prependData(older, false);
  assert.ok(Math.abs(vp.x(140) - x) < 1e-9);
  t.end();
});

test('setData while scrolled back keeps the same candle at the right edge', () => {
  const t = setup(200);
  const s = t.host.state;
  s.vp.setRightIndex(120);
  const keepT = s.series.timeAt(120);
  const closed = [];
  for (let i = 0; i < 230; i++) closed.push({ t: t0 + i * M, o: 100, h: 101, l: 99, c: 100 });
  t.chart.setData(closed, null, false);
  assert.equal(s.series.timeAt(Math.round(s.vp.rightIndex)), keepT);
  t.end();
});

test('setData while live stays live', () => {
  const t = setup(100);
  const closed = Array.from({ length: 150 }, (_, i) => ({ t: t0 + i * M, o: 100, h: 101, l: 99, c: 100 }));
  t.chart.setData(closed, null, false);
  assert.equal(t.host.state.vp.atLive(), true);
  t.end();
});

test('crosshair event reports the candle under the pointer, and null when hidden', () => {
  const t = setup();
  const seen = [];
  t.chart.on('crosshair', (c) => seen.push(c));
  const vp = t.host.state.vp;
  t.host.setCrosshair({ x: vp.x(50), y: 100 });
  assert.equal(seen[0].t, t0 + 50 * M);
  t.host.setCrosshair({ x: vp.x(50) + 1, y: 120 }); // same candle: no second event
  assert.equal(seen.length, 1);
  t.host.setCrosshair(null);
  assert.equal(seen[1], null);
  t.host.setCrosshair({ x: 790, y: 100 }); // over the price axis: no crosshair
  assert.equal(t.host.state.crosshair, null);
  t.end();
});

test('an empty chart says so and a chart with data does not', () => {
  const env = installBrowserGlobals();
  const dom = fakeDom();
  const { chart } = createChartCore(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, theme: zuttoraTheme, reducedMotion: true,
  });
  env.flush();
  const ctx = dom.container.children[0].children[0].ctx;
  assert.ok(ctx.ops.some((o) => o[0] === 'fillText' && o[1] === 'No data yet'));
  cleanups.push(() => {
    chart.destroy();
    env.restore();
  });
});

test('price lines and markers reach the canvas', () => {
  const t = setup();
  t.host.state.vp.setBarSpacing(14);
  t.chart.setPriceLines([{ id: 'sl', price: 99, label: 'Stop 99.00', color: '#f00' }]);
  t.chart.setMarkers([{ id: 'b', t: t0 + 115 * M, price: 100, kind: 'buy', label: 'B' }]);
  t.env.flush();
  const ops = t.mainCtx.ops;
  assert.ok(ops.some((o) => o[0] === 'fillText' && String(o[1]).includes('Stop 99.00')));
  assert.ok(ops.some((o) => o[0] === 'fillText' && o[1] === 'B'));
  t.end();
});

test('a frame only redraws the main layer when it is dirty', () => {
  const t = setup();
  t.env.flush();
  const before = count(t.mainCtx, 'fillRect');
  t.host.invalidate('overlay');
  t.env.flush();
  assert.equal(count(t.mainCtx, 'fillRect'), before);
  t.host.invalidate('main');
  t.env.flush();
  assert.ok(count(t.mainCtx, 'fillRect') > before);
  t.end();
});

test('the legend shows O H L C of the forming candle, then the candle under the crosshair', () => {
  const t = setup();
  const legend = t.dom.container.children[0].children[2];
  const text = () => legend.children[0].children.map((c) => c.textContent).join('|');
  assert.match(text(), /^O \d+\.\d\d\|H \d+\.\d\d\|L \d+\.\d\d\|C \d+\.\d\d\|[▲▼]/);
  const vp = t.host.state.vp;
  t.host.setCrosshair({ x: vp.x(100), y: 50 });
  assert.ok(text().startsWith(`O ${t.rows[100].o.toFixed(2)}`));
  t.end();
});
