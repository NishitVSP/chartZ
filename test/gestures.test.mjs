import test from 'node:test';
import assert from 'node:assert/strict';
import { Gestures, HOLD_MS } from '../src/interact/gestures.ts';

function rig() {
  const calls = [];
  let clock = 0;
  const timers = new Map();
  let nextTimer = 1;
  const target = {
    region: (x, y) => (x < 0 || y < 0 || x > 500 || y > 300 ? 'outside' : y >= 280 ? 'time' : x < 440 ? 'plot' : 'axis'),
    panBy: (dx) => calls.push(['pan', dx]),
    zoomAt: (x, f) => calls.push(['zoom', x, f]),
    scaleBy: (dy) => calls.push(['scale', dy]),
    resetAuto: () => calls.push(['resetAuto']),
    resetView: () => calls.push(['resetView']),
    showCrosshair: (x, y) => calls.push(['cross', x, y]),
    hideCrosshair: () => calls.push(['hide']),
    now: () => clock,
    setTimer: (fn, ms) => {
      const id = nextTimer++;
      timers.set(id, { fn, at: clock + ms });
      return id;
    },
    clearTimer: (id) => timers.delete(id),
  };
  return {
    g: new Gestures(target),
    calls,
    advance(ms) {
      clock += ms;
      for (const [id, t] of [...timers]) {
        if (t.at <= clock) {
          timers.delete(id);
          t.fn();
        }
      }
    },
    timers: () => timers.size,
  };
}
const P = (id, type, x, y, button = 0) => ({ id, type, x, y, button });

test('mouse: dragging the plot pans by the pointer movement', () => {
  const r = rig();
  assert.equal(r.g.down(P(1, 'mouse', 100, 100)), true);
  r.g.move(P(1, 'mouse', 140, 100));
  r.g.move(P(1, 'mouse', 150, 104));
  r.g.up(P(1, 'mouse', 150, 104));
  assert.deepEqual(r.calls.filter((c) => c[0] === 'pan'), [['pan', 40], ['pan', 10]]);
});

test('mouse: hover shows the crosshair in the plot and hides it elsewhere', () => {
  const r = rig();
  r.g.move(P(1, 'mouse', 100, 100));
  r.g.move(P(1, 'mouse', 470, 100)); // price axis
  r.g.leave();
  assert.deepEqual(r.calls, [['cross', 100, 100], ['hide'], ['hide']]);
});

test('mouse: the right button is ignored', () => {
  const r = rig();
  assert.equal(r.g.down(P(1, 'mouse', 100, 100, 2)), false);
});

test('a press outside the plot and axis is not taken', () => {
  const r = rig();
  assert.equal(r.g.down(P(1, 'mouse', 100, 290)), false); // time axis
  assert.equal(r.g.down(P(2, 'mouse', 900, 100)), false); // outside
});

test('double click resets the view in the plot and the scale on the axis', () => {
  const r = rig();
  r.g.down(P(1, 'mouse', 100, 100));
  r.g.up(P(1, 'mouse', 100, 100));
  r.advance(120);
  r.g.down(P(1, 'mouse', 102, 101));
  r.g.up(P(1, 'mouse', 102, 101));
  assert.deepEqual(r.calls.filter((c) => c[0] === 'resetView'), [['resetView']]);
  r.advance(1000);
  r.g.down(P(1, 'mouse', 470, 100));
  r.g.up(P(1, 'mouse', 470, 100));
  r.advance(100);
  r.g.down(P(1, 'mouse', 470, 100));
  r.g.up(P(1, 'mouse', 470, 100));
  assert.deepEqual(r.calls.filter((c) => c[0] === 'resetAuto'), [['resetAuto']]);
});

test('two slow clicks are not a double click', () => {
  const r = rig();
  r.g.down(P(1, 'mouse', 100, 100));
  r.g.up(P(1, 'mouse', 100, 100));
  r.advance(600);
  r.g.down(P(1, 'mouse', 100, 100));
  r.g.up(P(1, 'mouse', 100, 100));
  assert.equal(r.calls.filter((c) => c[0] === 'resetView').length, 0);
});

test('dragging the price axis scales it', () => {
  const r = rig();
  r.g.down(P(1, 'mouse', 470, 100));
  r.g.move(P(1, 'mouse', 470, 130));
  r.g.move(P(1, 'mouse', 470, 120));
  r.g.up(P(1, 'mouse', 470, 120));
  assert.deepEqual(r.calls.filter((c) => c[0] === 'scale'), [['scale', 30], ['scale', -10]]);
  assert.equal(r.calls.filter((c) => c[0] === 'resetAuto').length, 0); // a drag is not a tap
});

test('touch: a small wobble does not pan; a real drag pans from the start', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.g.move(P(1, 'touch', 103, 101));
  assert.equal(r.calls.filter((c) => c[0] === 'pan').length, 0);
  r.g.move(P(1, 'touch', 120, 102));
  r.g.move(P(1, 'touch', 130, 102));
  assert.deepEqual(r.calls.filter((c) => c[0] === 'pan'), [['pan', 20], ['pan', 10]]);
  assert.equal(r.timers(), 0); // the hold timer was cancelled
});

test('touch: press and hold shows the crosshair, dragging moves it, lifting hides it', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.advance(HOLD_MS - 10);
  assert.equal(r.calls.length, 0);
  r.advance(20);
  assert.deepEqual(r.calls, [['cross', 100, 100]]);
  r.g.move(P(1, 'touch', 160, 110));
  r.g.up(P(1, 'touch', 160, 110));
  assert.deepEqual(r.calls.slice(1), [['cross', 160, 110], ['hide']]);
  assert.equal(r.calls.filter((c) => c[0] === 'pan').length, 0);
});

test('touch: two fingers pinch around their midpoint', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.g.down(P(2, 'touch', 200, 100));
  r.g.move(P(2, 'touch', 300, 100)); // distance 100 -> 200
  const zoom = r.calls.find((c) => c[0] === 'zoom');
  assert.equal(zoom[1], 200); // midpoint of 100 and 300
  assert.equal(zoom[2], 2);
  r.g.up(P(2, 'touch', 300, 100));
  const before = r.calls.length;
  r.g.move(P(1, 'touch', 120, 100)); // the remaining finger does not pan after a pinch
  assert.equal(r.calls.length, before);
});

test('touch: a second finger cancels a pending long press', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.g.down(P(2, 'touch', 160, 100));
  r.advance(1000);
  assert.equal(r.calls.filter((c) => c[0] === 'cross').length, 0);
});

test('touch: a double tap resets the view', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.g.up(P(1, 'touch', 100, 100));
  r.advance(150);
  r.g.down(P(1, 'touch', 104, 98));
  r.g.up(P(1, 'touch', 104, 98));
  assert.equal(r.calls.filter((c) => c[0] === 'resetView').length, 1);
});

test('a cancelled pointer (the browser took over a vertical swipe) ends cleanly', () => {
  const r = rig();
  r.g.down(P(1, 'touch', 100, 100));
  r.g.cancel(P(1, 'touch', 100, 140));
  r.advance(1000);
  assert.equal(r.calls.filter((c) => c[0] === 'cross').length, 0);
  assert.equal(r.timers(), 0);
});
