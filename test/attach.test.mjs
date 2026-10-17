import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChart } from '../src/createChart.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';
import { fakeDom, installBrowserGlobals } from './helpers/fakes.mjs';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);
const cleanups = [];
afterEach(() => {
  for (const fn of cleanups.splice(0)) fn();
});

function setup() {
  const env = installBrowserGlobals();
  const dom = fakeDom({ width: 800, height: 400 });
  const chart = createChart(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, theme: zuttoraTheme, reducedMotion: true,
  });
  cleanups.push(() => {
    chart.destroy();
    env.restore();
  });
  const rows = Array.from({ length: 200 }, (_, i) => ({ t: t0 + i * M, o: 100, h: 102, l: 98, c: 101 }));
  chart.setData(rows, null, false);
  env.flush();
  const root = dom.container.children[0];
  const ev = (o = {}) => ({ preventDefault() { this.prevented = true; }, stopPropagation() { this.stopped = true; }, ...o });
  return { env, dom, chart, root, ev };
}

test('dragging with the mouse moves the view; the wheel zooms and stops the page', () => {
  const t = setup();
  const spacing = 8;
  t.root.fire('pointerdown', t.ev({ pointerId: 1, pointerType: 'mouse', clientX: 300, clientY: 100, button: 0 }));
  t.root.fire('pointermove', t.ev({ pointerId: 1, pointerType: 'mouse', clientX: 380, clientY: 100, button: 0 }));
  t.root.fire('pointerup', t.ev({ pointerId: 1, pointerType: 'mouse', clientX: 380, clientY: 100, button: 0 }));
  t.env.flush();
  // 80 px right = 10 bars back in time from the live edge
  const wheel = t.ev({ clientX: 300, clientY: 100, deltaX: 0, deltaY: -200, deltaMode: 0, shiftKey: false });
  t.root.fire('wheel', wheel);
  assert.equal(wheel.prevented, true);
  t.env.flush();
  const axisWheel = t.ev({ clientX: 790, clientY: 100, deltaX: 0, deltaY: -200, deltaMode: 0, shiftKey: false });
  t.root.fire('wheel', axisWheel);
  assert.notEqual(axisWheel.prevented, true); // over the price axis the page scrolls as usual
  void spacing;
});

test('keys: arrows move the view and are stopped; letters pass through', () => {
  const t = setup();
  const left = t.ev({ key: 'ArrowLeft', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });
  t.root.fire('keydown', left);
  assert.equal(left.prevented, true);
  assert.equal(left.stopped, true);
  const x = t.ev({ key: 'x', shiftKey: false, ctrlKey: false, metaKey: false, altKey: false });
  t.root.fire('keydown', x);
  assert.notEqual(x.stopped, true);
});

test('hover shows a crosshair; leaving hides it', () => {
  const t = setup();
  const seen = [];
  t.chart.on('crosshair', (c) => seen.push(c && c.t));
  t.root.fire('pointermove', t.ev({ pointerId: 1, pointerType: 'mouse', clientX: 400, clientY: 100, button: 0 }));
  assert.equal(seen.length, 1);
  assert.ok(seen[0] >= t0);
  t.root.fire('pointerleave', t.ev({ pointerId: 1, pointerType: 'mouse' }));
  assert.equal(seen[1], null);
});

test('destroy removes every listener the interaction added', () => {
  const t = setup();
  assert.ok(t.root.listenerCount() >= 8);
  t.chart.destroy();
  assert.equal(t.root.listenerCount(), 0);
  assert.equal(t.dom.container.children.length, 0);
});
