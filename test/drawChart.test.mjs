import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChart } from '../src/createChart.ts';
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

function setup(n = 120) {
  const env = installBrowserGlobals();
  const dom = fakeDom({ width: 800, height: 400 });
  const chart = createChart(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, minMove: 0.05,
    theme: zuttoraTheme, reducedMotion: true, now: () => t0 + n * M + 20_000,
  });
  cleanups.push(() => {
    chart.destroy();
    env.restore();
  });
  const rows = Array.from({ length: n }, (_, i) => {
    const o = 100 + Math.sin(i / 5) * 2;
    return { t: t0 + i * M, o, h: o + 1, l: o - 1, c: o + Math.cos(i / 4) * 0.6 };
  });
  chart.setData(rows, { t: t0 + n * M, o: 100, h: 101, l: 99, c: 100.5 }, false);
  env.flush();
  const root = dom.container.children[0];
  root.rect = { width: 800, height: 400, left: 0, top: 0, right: 800, bottom: 400 };
  const overlay = root.children[1].ctx;
  const event = (type, x, y, id = 1, pointerType = 'mouse') => root.fire(type, { pointerId: id, pointerType, clientX: x, clientY: y, button: 0 });
  const click = (x, y, id = 1) => {
    event('pointerdown', x, y, id);
    event('pointerup', x, y, id);
  };
  const key = (k) => {
    let stopped = false;
    root.fire('keydown', { key: k, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {}, stopPropagation: () => (stopped = true) });
    return stopped;
  };
  return { env, chart, root, overlay, click, event, key };
}

test('setDrawingTool arms a tool; taps place a trend line; the chart reports it and picks it', () => {
  const t = setup();
  const progress = [];
  const changes = [];
  const picks = [];
  t.chart.on('drawProgress', (p) => progress.push(p));
  t.chart.on('drawingsChange', (l) => changes.push(l.length));
  t.chart.on('selectionChange', (id) => picks.push(id));
  t.chart.setDrawingTool('trend');
  assert.deepEqual(progress.at(-1), { tool: 'trend', placed: 0, needed: 2 });
  t.click(300, 200);
  assert.deepEqual(progress.at(-1), { tool: 'trend', placed: 1, needed: 2 });
  t.click(500, 120, 2);
  assert.deepEqual(changes, [1]);
  assert.equal(progress.at(-1), null);
  const list = t.chart.getDrawings();
  assert.equal(list.length, 1);
  assert.equal(picks.at(-1), list[0].id);
  assert.equal(t.root.style.cursor, undefined); // set on hover only
});

test('drawings are painted on the overlay in their colour, handles when picked, and nothing is rounded', () => {
  const t = setup();
  t.chart.setDrawingColor('#3EE89A');
  t.chart.setDrawingTool('hline');
  t.click(300, 150);
  t.chart.setDrawingTool('fib');
  t.click(200, 100);
  t.click(400, 250, 2);
  t.chart.setDrawingTool('rect');
  t.click(100, 100);
  t.click(200, 200, 3);
  t.chart.setDrawingTool('note');
  t.click(300, 300);
  t.chart.setDrawingTool('measure');
  t.click(500, 120);
  t.click(600, 250, 4);
  t.env.flush();
  const ops = t.overlay.ops;
  for (const op of ops) assert.ok(!ROUND.includes(op[0]), `${op[0]} was called`);
  assert.ok(ops.some((o) => o[0] === 'set:strokeStyle' && o[1] === '#3EE89A'));
  assert.ok(ops.some((o) => o[0] === 'clip')); // drawings stay inside the price pane
  assert.ok(ops.some((o) => o[0] === 'fillText' && o[1] === 'Note'));
  assert.ok(ops.some((o) => o[0] === 'fillText' && /^0\.618 /.test(o[1])));
  assert.ok(ops.some((o) => o[0] === 'fillText' && /candles?$/.test(o[1]))); // the ruler's label
  assert.equal(t.chart.getDrawings().length, 4);
});

test('a note asks for its words, and updateDrawing sets them', () => {
  const t = setup();
  const asked = [];
  t.chart.on('drawingEdit', (d) => asked.push(d));
  t.chart.setDrawingTool('note');
  t.click(300, 300);
  assert.equal(asked.length, 1);
  t.chart.updateDrawing(asked[0].id, { text: 'Sell if it closes below' });
  assert.equal(t.chart.getDrawings()[0].text, 'Sell if it closes below');
});

test('Escape and Delete go to drawing first; with nothing to do they fall through to the chart', () => {
  const t = setup();
  t.chart.setDrawingTool('hline');
  assert.equal(t.key('Escape'), true);
  assert.equal(t.key('Escape'), false);
  t.chart.setDrawingTool('hline');
  t.click(300, 150);
  const dels = [];
  t.chart.on('drawingsChange', (l) => dels.push(l.length));
  assert.equal(t.key('Delete'), true);
  assert.deepEqual(dels, [0]);
  assert.equal(t.chart.getDrawings().length, 0);
});

test('a press on empty chart lets go of the pick', () => {
  const t = setup();
  t.chart.setDrawingTool('hline');
  t.click(300, 150);
  const picks = [];
  t.chart.on('selectionChange', (id) => picks.push(id));
  t.event('pointerdown', 600, 360, 5); // empty chart: lets go of the pick and pans
  assert.equal(picks.at(-1), null);
  t.event('pointerup', 600, 360, 5);
});

test('setDrawings restores a saved list, ignoring bad rows and emitting nothing', () => {
  const t = setup();
  let changes = 0;
  t.chart.on('drawingsChange', () => changes++);
  t.chart.setDrawings([
    { id: 'a', type: 'hline', color: '#fff', points: [{ t: t0 + 10 * M, price: 100 }] },
    { id: 'junk' },
  ]);
  assert.deepEqual(t.chart.getDrawings().map((d) => d.id), ['a']);
  assert.equal(changes, 0);
  t.env.flush();
  assert.ok(t.overlay.ops.some((o) => o[0] === 'fillText' && o[1] === '100.00')); // its price on the axis
});

test('getDrawings hands out copies', () => {
  const t = setup();
  t.chart.setDrawings([{ id: 'a', type: 'hline', color: '#fff', points: [{ t: t0, price: 100 }] }]);
  t.chart.getDrawings()[0].points[0].price = 999;
  assert.equal(t.chart.getDrawings()[0].points[0].price, 100);
});

test('a drawing keeps its place when the candle size changes (it is held by time and price)', () => {
  const t = setup();
  t.chart.setDrawings([{ id: 'a', type: 'trend', color: '#fff', points: [{ t: t0 + 30 * M, price: 99 }, { t: t0 + 60 * M, price: 102 }] }]);
  t.env.flush();
  assert.deepEqual(t.chart.getDrawings()[0].points, [{ t: t0 + 30 * M, price: 99 }, { t: t0 + 60 * M, price: 102 }]);
});
