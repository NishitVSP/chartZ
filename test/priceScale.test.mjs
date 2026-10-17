import test from 'node:test';
import assert from 'node:assert/strict';
import { niceStep, autoRange, axisTicks, pinSide, PriceScale } from '../src/core/priceScale.ts';

test('niceStep table', () => {
  assert.equal(niceStep(0.37, 0.01), 0.5);
  assert.equal(niceStep(3.1, 0.05), 5);
  assert.equal(niceStep(0.012, 0.05), 0.05);
  assert.equal(niceStep(220, 0.05), 250);
  assert.equal(niceStep(1, 0.01), 1);
  assert.equal(niceStep(0.9, 0.01), 1);
  assert.equal(niceStep(7, 0.01), 10);
});

test('autoRange pads 8 % top and bottom', () => {
  const r = autoRange({ min: 100, max: 200 }, [], [], 0.05);
  assert.equal(r.min, 92);
  assert.equal(r.max, 208);
});

test('autoRange of a flat series pads by 0.1 % or ten ticks', () => {
  const a = autoRange({ min: 200, max: 200 }, [], [], 0.05);
  assert.ok(Math.abs(a.min - 199.5) < 1e-9 && Math.abs(a.max - 200.5) < 1e-9); // 10 * 0.05 = 0.5 > 0.2
  const b = autoRange({ min: 5000, max: 5000 }, [], [], 0.01);
  assert.ok(Math.abs(b.max - 5005) < 1e-9);
});

test('price lines inside half a span widen the range; far ones do not', () => {
  const near = autoRange({ min: 100, max: 200 }, [], [{ id: 'sl', price: 60, label: '', color: '' }], 0.05);
  assert.equal(near.min, 60 - 0.08 * 140);
  const far = autoRange({ min: 100, max: 200 }, [], [{ id: 'sl', price: 10, label: '', color: '' }], 0.05);
  assert.equal(far.min, 92);
});

test('indicator values widen the range', () => {
  const r = autoRange({ min: 100, max: 200 }, [90, 210, NaN], [], 0.05);
  assert.ok(r.min < 90 && r.max > 210);
});

test('pinSide', () => {
  const range = { min: 90, max: 110 };
  assert.equal(pinSide(120, range), 'above');
  assert.equal(pinSide(80, range), 'below');
  assert.equal(pinSide(100, range), null);
});

test('axisTicks are multiples of a nice step inside the range', () => {
  const ticks = axisTicks({ min: 92, max: 208 }, 400, 0.05); // target 10 labels, raw step 11.6 -> 20
  assert.deepEqual(ticks, [100, 120, 140, 160, 180, 200]);
  assert.deepEqual(axisTicks({ min: 1, max: 1 }, 400, 0.05), []);
  const fine = axisTicks({ min: 0.9, max: 1.3 }, 120, 0.05); // target 3, raw 0.133 -> 0.2
  assert.deepEqual(fine, [1, 1.2]);
});

test('PriceScale y and priceAt are inverses', () => {
  const s = new PriceScale();
  s.setPane(10, 300);
  s.setRange({ min: 100, max: 200 });
  assert.equal(s.y(200), 10);
  assert.equal(s.y(100), 310);
  assert.ok(Math.abs(s.priceAt(s.y(137.5)) - 137.5) < 1e-9);
});

test('scaleBy zooms around the centre and sticks until reset', () => {
  const s = new PriceScale();
  s.setPane(0, 300);
  s.setRange({ min: 100, max: 200 });
  s.scaleBy(Math.log(2) / 0.005); // factor 2
  assert.ok(Math.abs(s.min - 50) < 1e-6 && Math.abs(s.max - 250) < 1e-6);
  assert.equal(s.manual, true);
  s.resetAuto();
  assert.equal(s.manual, false);
});
