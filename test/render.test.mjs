import test from 'node:test';
import assert from 'node:assert/strict';
import { Tween } from '../src/render/tween.ts';
import { Scheduler } from '../src/render/scheduler.ts';
import { computeLayout } from '../src/render/layout.ts';
import { spreadTags } from '../src/render/drawPriceLines.ts';
import { HeikinBars, SeriesBars } from '../src/render/bars.ts';
import { CandleSeries } from '../src/core/series.ts';

test('tween eases toward its target and finishes', () => {
  const t = new Tween(10);
  t.set(20, 1000, 180);
  assert.equal(t.value(1000), 10);
  const mid = t.value(1090);
  assert.ok(mid > 15 && mid < 20); // ease-out: past halfway at half time
  assert.equal(t.value(1180), 20);
  assert.equal(t.active(1100), true);
  assert.equal(t.active(1200), false);
});

test('tween with zero duration jumps; jump() resets', () => {
  const t = new Tween(1);
  t.set(5, 0, 0);
  assert.equal(t.value(0), 5);
  assert.equal(t.active(0), false);
  t.jump(9);
  assert.equal(t.value(1), 9);
});

test('a retargeted tween starts from where it is', () => {
  const t = new Tween(0);
  t.set(100, 0, 100);
  const at = t.value(50);
  t.set(0, 50, 100);
  assert.equal(t.value(50), at);
});

test('scheduler batches invalidations into one frame and repeats while animating', () => {
  const queue = [];
  let draws = 0;
  let again = 2;
  const s = new Scheduler(
    () => {
      draws++;
      return again-- > 0;
    },
    (cb) => queue.push(cb),
    () => {},
  );
  s.invalidate('main');
  s.invalidate('overlay');
  s.invalidate('main');
  assert.equal(queue.length, 1);
  queue.shift()(0);
  assert.equal(draws, 1);
  assert.equal(queue.length, 1); // asked for the next frame itself
  queue.shift()(16);
  queue.shift()(32);
  assert.equal(draws, 3);
  assert.equal(queue.length, 0);
});

test('scheduler passes the dirty flags and clears them', () => {
  const queue = [];
  const seen = [];
  const s = new Scheduler((flags) => { seen.push({ ...flags }); return false; }, (cb) => queue.push(cb), () => {});
  s.invalidate('overlay');
  queue.shift()(0);
  assert.deepEqual(seen[0], { main: false, overlay: true });
});

test('a stopped scheduler never draws', () => {
  const queue = [];
  let draws = 0;
  const s = new Scheduler(() => { draws++; return false; }, (cb) => queue.push(cb), () => { queue.length = 0; });
  s.invalidate('main');
  s.stop();
  s.invalidate('main');
  assert.equal(queue.length, 0);
  assert.equal(draws, 0);
});

test('layout: axes and sub panes', () => {
  const l = computeLayout(800, 400, 70, 0);
  assert.equal(l.plotRight, 730);
  assert.equal(l.timeTop, 378);
  assert.equal(l.mainHeight, 378);
  const narrow = computeLayout(300, 400, 10, 0);
  assert.equal(narrow.axisWidth, 56); // minimum
  const two = computeLayout(800, 400, 70, 2);
  assert.equal(two.subs.length, 2);
  assert.ok(two.mainHeight >= 378 * 0.3 - 1);
  assert.equal(two.subs[0].top, two.mainHeight);
});

test('spreadTags keeps tags apart, inside the pane, in the original order', () => {
  const out = spreadTags([100, 102, 101], 20, 10, 300);
  const sorted = [...out].sort((a, b) => a - b);
  for (let i = 1; i < sorted.length; i++) assert.ok(sorted[i] - sorted[i - 1] >= 20 - 1e-9);
  assert.ok(out[0] < out[2] && out[2] < out[1]); // the order of the inputs by y is kept
  const edge = spreadTags([298, 299, 300], 20, 10, 300);
  assert.ok(Math.max(...edge) <= 300 && Math.min(...edge) >= 10);
  assert.deepEqual(spreadTags([], 20, 0, 100), []);
});

test('bars: the forming candle uses the tweened close', () => {
  const s = new CandleSeries();
  s.setData([{ t: 0, o: 10, h: 12, l: 9, c: 11 }], { t: 60000, o: 11, h: 13, l: 10, c: 12 }, false);
  const b = new SeriesBars(s);
  const out = { o: 0, h: 0, l: 0, c: 0 };
  b.at(1, out);
  assert.equal(out.c, 12);
  b.drawnClose = 11.5;
  b.at(1, out);
  assert.equal(out.c, 11.5);
  b.at(0, out);
  assert.equal(out.c, 11); // closed candles are untouched
});

test('Heikin-Ashi bars: the forming candle follows the last closed one', () => {
  const s = new CandleSeries();
  s.setData([{ t: 0, o: 10, h: 14, l: 9, c: 12 }], { t: 60000, o: 12, h: 15, l: 11, c: 14 }, false);
  const b = new HeikinBars(s);
  b.rebuild();
  const out = { o: 0, h: 0, l: 0, c: 0 };
  b.at(0, out);
  assert.deepEqual(out, { o: 11, h: 14, l: 9, c: 11.25 });
  b.at(1, out);
  // c = (12+15+11+14)/4 = 13; o = (11 + 11.25)/2 = 11.125
  assert.deepEqual(out, { o: 11.125, h: 15, l: 11, c: 13 });
  s.forming.c = 15;
  s.forming.h = 16;
  b.refreshForming();
  b.at(1, out);
  assert.equal(out.c, (12 + 16 + 11 + 15) / 4);
});
