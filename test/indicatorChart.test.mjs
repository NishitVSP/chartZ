import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChartCore } from '../src/chart.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';
import { fakeDom, installBrowserGlobals } from './helpers/fakes.mjs';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);
const ROUND = ['arc', 'arcTo', 'roundRect', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo'];
const cleanups = [];
afterEach(() => {
  for (const fn of cleanups.splice(0)) fn();
});

const ALL = [
  { id: 'sma', type: 'sma', period: 20, color: '#FFD34D' },
  { id: 'bb', type: 'bollinger', period: 20, stdDev: 2, color: '#6EA8FF' },
  { id: 'rsi', type: 'rsi', period: 14, color: '#C792EA' },
  { id: 'macd', type: 'macd', fast: 12, slow: 26, signal: 9, color: '#6EA8FF', signalColor: '#FFD34D' },
];

function setup(n = 120) {
  const env = installBrowserGlobals();
  const dom = fakeDom({ width: 800, height: 520 });
  const { chart, host } = createChartCore(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, minMove: 0.05,
    theme: zuttoraTheme, reducedMotion: true, now: () => t0 + n * M + 20_000,
  });
  cleanups.push(() => {
    chart.destroy();
    env.restore();
  });
  let p = 100;
  const rows = Array.from({ length: n }, (_, i) => {
    const o = p;
    p += Math.sin(i / 3) * 1.2;
    return { t: t0 + i * M, o, h: Math.max(o, p) + 0.5, l: Math.min(o, p) - 0.5, c: p };
  });
  chart.setData(rows, { t: t0 + n * M, o: p, h: p + 0.2, l: p - 0.2, c: p + 0.1 }, false);
  env.flush();
  const root = dom.container.children[0];
  const canvases = root.children.filter((c) => c.tag === 'canvas');
  const legend = root.children[2];
  return { env, dom, chart, host, canvases, legend, ops: () => canvases.flatMap((c) => c.ctx.ops) };
}

const legendText = (legend) => {
  const out = [];
  const walk = (el) => {
    if (el._text) out.push(el._text);
    el.children.forEach(walk);
  };
  walk(legend);
  return out.join(' | ');
};

test('sub panes appear for RSI and MACD only, and stack under the price', () => {
  const t = setup();
  t.chart.setIndicators([ALL[0], ALL[1]]);
  t.env.flush();
  assert.equal(t.host.layout().subs.length, 0);
  t.chart.setIndicators(ALL);
  t.env.flush();
  const l = t.host.layout();
  assert.equal(l.subs.length, 2);
  assert.equal(l.subs[0].top, l.mainHeight);
  assert.equal(l.subs[1].top, l.subs[0].top + l.subs[0].height);
  assert.equal(l.subs[1].top + l.subs[1].height, l.timeTop);
  t.chart.setIndicators([]);
  t.env.flush();
  assert.equal(t.host.layout().subs.length, 0);
});

test('a frame with every indicator draws lines, a clip for the main pane, and never rounds anything', () => {
  const t = setup();
  t.chart.setIndicators(ALL);
  t.chart.applyTick(103, t0 + 120 * M + 3_000);
  t.env.flush();
  const ops = t.ops();
  for (const op of ops) assert.ok(!ROUND.includes(op[0]), `${op[0]} was called`);
  assert.ok(ops.some((o) => o[0] === 'clip'));
  assert.ok(ops.some((o) => o[0] === 'set:strokeStyle' && o[1] === '#C792EA')); // the RSI line
  assert.ok(ops.some((o) => o[0] === 'fillText' && o[1] === 'RSI 14'));
  assert.ok(ops.some((o) => o[0] === 'fillText' && o[1] === 'MACD 12 26 9'));
});

test('the legend lists each indicator at the newest candle, and at the crosshair when there is one', () => {
  const t = setup();
  t.chart.setIndicators(ALL);
  t.env.flush();
  assert.match(legendText(t.legend), /SMA 20 \d+\.\d\d/);
  assert.match(legendText(t.legend), /RSI 14 \d+\.\d/);
  assert.match(legendText(t.legend), /MACD -?\d+\.\d\d sig -?\d+\.\d\d/);
  t.chart.fitAll(); // every candle in view, so candle 5 is on screen
  t.env.flush();
  t.host.setCrosshair({ x: t.host.state.vp.x(5), y: 100 });
  assert.match(legendText(t.legend), /SMA 20 –/); // candle 5 is still warming up
  assert.match(legendText(t.legend), /RSI 14 –/);
});

test('moving the crosshair into a sub pane draws a horizontal line and a tag with that pane\'s value', () => {
  const t = setup();
  t.chart.setIndicators([ALL[2]]);
  t.env.flush();
  const l = t.host.layout();
  const overlay = t.canvases[1].ctx;
  t.host.setCrosshair({ x: t.host.state.vp.x(100), y: l.subs[0].top + l.subs[0].height / 2 });
  t.env.flush();
  const tags = overlay.ops.filter((o) => o[0] === 'fillText').map((o) => o[1]);
  assert.ok(tags.some((s) => /^\d+\.\d\d$/.test(s)), `tags: ${tags}`);
});

test('a live tick moves the indicator values without a rebuild, and a slot close adds one', () => {
  const t = setup();
  t.chart.setIndicators([ALL[0]]);
  const sma = t.host.state.indicators.entries[0].calc.lines.main;
  const n = sma.length;
  const before = sma[n - 1];
  t.chart.applyTick(150, t0 + 120 * M + 4_000);
  assert.equal(sma.length, n);
  assert.ok(sma[n - 1] > before);
  t.chart.applyTick(150, t0 + 121 * M + 1_000);
  assert.equal(sma.length, n + 1);
});

test('the right-hand strip beside a sub pane is not a handle for the price scale', () => {
  const t = setup();
  t.chart.setIndicators([ALL[2]]);
  t.env.flush();
  const l = t.host.layout();
  const root = t.dom.container.children[0];
  const before = t.host.state.scale.manual;
  root.rect = { width: 800, height: 520, left: 0, top: 0, right: 800, bottom: 520 };
  root.fire('pointerdown', { pointerId: 1, pointerType: 'mouse', clientX: l.plotRight + 10, clientY: l.subs[0].top + 20, button: 0 });
  root.fire('pointermove', { pointerId: 1, pointerType: 'mouse', clientX: l.plotRight + 10, clientY: l.subs[0].top + 60, button: 0 });
  root.fire('pointerup', { pointerId: 1, pointerType: 'mouse', clientX: l.plotRight + 10, clientY: l.subs[0].top + 60, button: 0 });
  assert.equal(t.host.state.scale.manual, before);
});
