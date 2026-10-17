import test from 'node:test';
import assert from 'node:assert/strict';
import { handleWheel } from '../src/interact/wheel.ts';
import { handleKey } from '../src/interact/keyboard.ts';

function wheelRig(inPlot = true) {
  const calls = [];
  return {
    calls,
    t: { inPlot: () => inPlot, panBy: (d) => calls.push(['pan', d]), zoomAt: (x, f) => calls.push(['zoom', x, f]) },
  };
}
const W = (o) => ({ x: 200, y: 100, deltaX: 0, deltaY: 0, deltaMode: 0, shiftKey: false, ...o });

test('wheel zooms with exp(-deltaY * 0.002) anchored at the pointer', () => {
  const r = wheelRig();
  assert.equal(handleWheel(W({ deltaY: -100 }), r.t), true);
  assert.equal(r.calls[0][1], 200);
  assert.ok(Math.abs(r.calls[0][2] - Math.exp(0.2)) < 1e-12); // scroll up zooms in
  handleWheel(W({ deltaY: 100 }), r.t);
  assert.ok(r.calls[1][2] < 1);
});

test('shift-wheel and sideways scrolling pan', () => {
  const r = wheelRig();
  assert.equal(handleWheel(W({ deltaY: 60, shiftKey: true }), r.t), true);
  assert.equal(handleWheel(W({ deltaX: 40, deltaY: 3 }), r.t), true);
  assert.deepEqual(r.calls, [['pan', -60], ['pan', -40]]);
});

test('line-mode wheels are converted to pixels', () => {
  const r = wheelRig();
  handleWheel(W({ deltaY: 3, deltaMode: 1 }), r.t);
  assert.ok(Math.abs(r.calls[0][2] - Math.exp(-48 * 0.002)) < 1e-12);
});

test('over the axis or with no movement the page keeps the event', () => {
  const off = wheelRig(false);
  assert.equal(handleWheel(W({ deltaY: -100 }), off.t), false);
  const on = wheelRig(true);
  assert.equal(handleWheel(W({}), on.t), false);
  assert.equal(on.calls.length, 0);
});

function keyRig(crosshair = false) {
  const calls = [];
  return {
    calls,
    t: {
      barSpacing: () => 8,
      plotCentre: () => 300,
      panBy: (d) => calls.push(['pan', d]),
      zoomAt: (x, f) => calls.push(['zoom', x, f]),
      scrollToLive: () => calls.push(['live']),
      goToOldest: () => calls.push(['oldest']),
      hideCrosshair: () => calls.push(['hide']),
      crosshairVisible: () => crosshair,
    },
  };
}
const K = (key, o = {}) => ({ key, shiftKey: false, ctrlKey: false, metaKey: false, altKey: false, ...o });

test('keys: arrows pan one bar, shift ten bars', () => {
  const r = keyRig();
  assert.equal(handleKey(K('ArrowLeft'), r.t), true);
  handleKey(K('ArrowRight'), r.t);
  handleKey(K('ArrowLeft', { shiftKey: true }), r.t);
  assert.deepEqual(r.calls, [['pan', 8], ['pan', -8], ['pan', 80]]);
});

test('keys: plus, equals and minus zoom; End and Home jump', () => {
  const r = keyRig();
  handleKey(K('+'), r.t);
  handleKey(K('='), r.t);
  handleKey(K('-'), r.t);
  handleKey(K('End'), r.t);
  handleKey(K('Home'), r.t);
  assert.deepEqual(r.calls, [['zoom', 300, 1.25], ['zoom', 300, 1.25], ['zoom', 300, 0.8], ['live'], ['oldest']]);
});

test('keys: Escape is only taken when a crosshair is showing', () => {
  assert.equal(handleKey(K('Escape'), keyRig(false).t), false);
  const r = keyRig(true);
  assert.equal(handleKey(K('Escape'), r.t), true);
  assert.deepEqual(r.calls, [['hide']]);
});

test('keys: letters and browser shortcuts are never taken', () => {
  const r = keyRig(true);
  for (const k of ['x', 'X', 'a', 'Enter', ' ', 'Tab']) assert.equal(handleKey(K(k), r.t), false, k);
  assert.equal(handleKey(K('+', { ctrlKey: true }), r.t), false);
  assert.equal(handleKey(K('-', { metaKey: true }), r.t), false);
  assert.equal(r.calls.length, 0);
});
