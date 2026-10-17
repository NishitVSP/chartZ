import test from 'node:test';
import assert from 'node:assert/strict';
import { heikinAshi } from '../src/core/heikinAshi.ts';

test('formulas on three candles', () => {
  const src = [
    { t: 1, o: 10, h: 14, l: 9, c: 12 },
    { t: 2, o: 12, h: 15, l: 11, c: 14 },
    { t: 3, o: 14, h: 14, l: 10, c: 11 },
  ];
  const ha = heikinAshi(src);
  // first: c = (10+14+9+12)/4 = 11.25, o = (10+12)/2 = 11
  assert.deepEqual(ha[0], { t: 1, o: 11, h: 14, l: 9, c: 11.25 });
  // second: c = (12+15+11+14)/4 = 13, o = (11 + 11.25)/2 = 11.125
  assert.deepEqual(ha[1], { t: 2, o: 11.125, h: 15, l: 11, c: 13 });
  // third: c = (14+14+10+11)/4 = 12.25, o = (11.125+13)/2 = 12.0625, h = 14, l = 10
  assert.deepEqual(ha[2], { t: 3, o: 12.0625, h: 14, l: 10, c: 12.25 });
  assert.equal(src[0].o, 10); // input untouched
});
