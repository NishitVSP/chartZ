import test from 'node:test';
import assert from 'node:assert/strict';
import { Viewport, MoreGate, LIVE_MARGIN } from '../src/core/viewport.ts';

const make = (last = 99) => {
  const v = new Viewport();
  v.setPlot(0, 800);
  v.setLastIndex(last);
  v.goLive();
  return v;
};

test('live view: rightIndex sits LIVE_MARGIN past the last bar', () => {
  const v = make();
  assert.equal(v.rightIndex, 99 + LIVE_MARGIN);
  assert.equal(v.atLive(), true);
});

test('x and indexAt round trip', () => {
  const v = make();
  for (const i of [0, 10.5, 99]) assert.ok(Math.abs(v.indexAt(v.x(i)) - i) < 1e-9);
});

test('panBy moves the view and clamps both ends', () => {
  const v = make();
  v.panBy(80); // drag right by 80 px = 10 bars back in time
  assert.equal(v.rightIndex, 99 + LIVE_MARGIN - 10);
  assert.equal(v.atLive(), false);
  v.panBy(1e9);
  assert.equal(v.rightIndex, 4); // 4 bars stay visible
  v.panBy(-1e9);
  assert.equal(v.rightIndex, 99 + 800 / 8 / 2); // at most half a screen of future
});

test('zoomAt keeps the bar under the cursor in place (not live)', () => {
  const v = make();
  v.panBy(400);
  const x = 300;
  const before = v.indexAt(x);
  v.zoomAt(x, 1.5);
  assert.ok(Math.abs(v.indexAt(x) - before) < 1e-9);
  assert.equal(v.barSpacing, 12);
});

test('zoomAt on a live view stays live', () => {
  const v = make();
  v.zoomAt(200, 2);
  assert.equal(v.atLive(), true);
  assert.equal(v.rightIndex, 99 + LIVE_MARGIN);
});

test('bar spacing is clamped to [2, 48]', () => {
  const v = make();
  v.zoomAt(100, 1000);
  assert.equal(v.barSpacing, 48);
  v.zoomAt(100, 1e-6);
  assert.equal(v.barSpacing, 2);
});

test('onAppend follows the market when live, not when scrolled back', () => {
  const v = make();
  v.onAppend(100);
  assert.equal(v.rightIndex, 100 + LIVE_MARGIN);
  assert.equal(v.atLive(), true);
  v.panBy(400); // scrolled back
  const r = v.rightIndex;
  v.onAppend(101);
  assert.equal(v.rightIndex, r);
});

test('onPrepend keeps the view still on screen', () => {
  const v = make();
  v.panBy(400);
  const xBefore = v.x(60);
  v.onPrepend(25); // old bar 60 is now bar 85
  assert.ok(Math.abs(v.x(85) - xBefore) < 1e-9);
});

test('onShift keeps the view still on screen', () => {
  const v = make();
  v.panBy(400);
  const xBefore = v.x(60);
  v.onShift(3);
  assert.ok(Math.abs(v.x(57) - xBefore) < 1e-9);
});

test('fitAll shows every candle and goes live', () => {
  const v = make(199);
  v.fitAll();
  assert.equal(v.atLive(), true);
  assert.ok(v.x(0) >= -0.0001);
  assert.ok(v.barSpacing <= 800 / 203 + 1e-9);
});

test('visibleRange covers the plot and never leaves the data', () => {
  const v = make();
  const r = v.visibleRange();
  assert.equal(r.to, 99);
  assert.ok(r.from >= 0 && r.from < 99);
  const empty = new Viewport();
  assert.equal(empty.visibleRange(), null);
});

test('MoreGate fires once per approach', () => {
  const g = new MoreGate();
  assert.equal(g.check(200, true), false); // far from the left edge
  assert.equal(g.check(40, true), true);
  assert.equal(g.check(30, true), false); // pending
  g.clear(); // older candles arrived
  assert.equal(g.check(30, true), true);
  g.clear();
  assert.equal(g.check(10, false), false); // nothing more to load
});
