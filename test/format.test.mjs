import test from 'node:test';
import assert from 'node:assert/strict';
import { formatCountdown, priceFormatter, changeParts } from '../src/core/format.ts';

test('countdown', () => {
  assert.equal(formatCountdown(42_000), '0:42');
  assert.equal(formatCountdown(41_001), '0:42'); // rounds up, never shows 0:00 early
  assert.equal(formatCountdown(0), '0:00');
  assert.equal(formatCountdown(-5), '0:00');
  assert.equal(formatCountdown(8_045_000), '2:14:05');
  assert.equal(formatCountdown(3_600_000), '1:00:00');
});

test('price formatter keeps fixed decimals and Indian grouping', () => {
  assert.equal(priceFormatter(2)(231.8), '231.80');
  assert.equal(priceFormatter(2)(123456.5), '1,23,456.50');
  assert.equal(priceFormatter(0)(22300), '22,300');
});

test('change parts of one candle', () => {
  assert.deepEqual(changeParts(231.8, 232.6, 2), { direction: 1, arrow: '▲', amount: '+0.80', percent: '+0.35%' });
  const down = changeParts(100, 99, 2);
  assert.equal(down.direction, -1);
  assert.equal(down.arrow, '▼');
  assert.equal(down.amount, '−1.00');
  assert.equal(down.percent, '−1.00%');
  assert.deepEqual(changeParts(5, 5, 2), { direction: 0, arrow: '', amount: '0.00', percent: '0.00%' });
});
