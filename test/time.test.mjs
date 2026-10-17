import test from 'node:test';
import assert from 'node:assert/strict';
import {
  bucketStart, INTERVAL_MS, IST_OFFSET_MS, formatSlotTime, formatClock, formatDate, clockParts,
} from '../src/core/time.ts';

const input = Date.parse('2026-10-17T05:36:15.000Z');
// Same table as the backend (design doc section 4).
const vectors = [
  ['1m', '2026-10-17T05:36:00.000Z'],
  ['5m', '2026-10-17T05:35:00.000Z'],
  ['10m', '2026-10-17T05:30:00.000Z'],
  ['1h', '2026-10-17T05:30:00.000Z'],
  ['3h', '2026-10-17T03:30:00.000Z'],
  ['6h', '2026-10-17T00:30:00.000Z'],
  ['1D', '2026-10-16T18:30:00.000Z'],
];

for (const [id, iso] of vectors) {
  test(`bucketStart ${id}`, () => {
    assert.equal(new Date(bucketStart(input, INTERVAL_MS[id])).toISOString(), iso);
  });
}

test('bucketStart edge vector: last millisecond of an IST day', () => {
  const t = Date.parse('2026-10-16T18:29:59.999Z');
  assert.equal(new Date(bucketStart(t, INTERVAL_MS['1D'])).toISOString(), '2026-10-15T18:30:00.000Z');
});

test('a slot start maps to itself', () => {
  const s = bucketStart(input, INTERVAL_MS['5m']);
  assert.equal(bucketStart(s, INTERVAL_MS['5m']), s);
});

test('labels read IST fields, not local time', () => {
  const t = Date.parse('2026-10-17T05:30:00.000Z');
  assert.equal(formatClock(t), '11:00');
  assert.equal(formatDate(t), '17 Oct');
  assert.deepEqual(clockParts(t, IST_OFFSET_MS), { year: 2026, month: 9, day: 17, hour: 11, minute: 0 });
});

test('slot time tag', () => {
  assert.equal(formatSlotTime(Date.parse('2026-10-17T09:05:00.000Z'), INTERVAL_MS['5m']), '17 Oct 14:35');
  assert.equal(formatSlotTime(Date.parse('2026-10-16T18:30:00.000Z'), INTERVAL_MS['1D']), '17 Oct 2026');
});
