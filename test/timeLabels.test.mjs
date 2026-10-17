import test from 'node:test';
import assert from 'node:assert/strict';
import { pickTimeLabels, MIN_LABEL_GAP } from '../src/core/timeLabels.ts';
import { INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';

const M5 = INTERVAL_MS['5m'];
const start = Date.parse('2026-10-16T09:30:00.000Z'); // 16 Oct 15:00 IST
const bars = (n, step, spacing = 8, from = start) =>
  Array.from({ length: n }, (_, i) => ({ t: from + i * step, x: i * spacing }));

test('a day boundary always gets its date label', () => {
  // 15:00 IST on the 16th, 5-minute bars across midnight IST.
  const b = bars(120, M5);
  const labels = pickTimeLabels(b, start - M5, M5, IST_OFFSET_MS);
  const dateLabel = labels.find((l) => l.text === '17 Oct');
  assert.ok(dateLabel, 'no 17 Oct label');
  assert.equal(dateLabel.weight, 3);
  // the bar at 00:00 IST on the 17th is index (9 hours) / 5 min = 108
  assert.equal(dateLabel.x, 108 * 8);
});

test('no two labels are closer than 72 px, and they are sorted left to right', () => {
  const labels = pickTimeLabels(bars(400, M5, 6), start - M5, M5, IST_OFFSET_MS);
  assert.ok(labels.length > 3);
  for (let i = 1; i < labels.length; i++) {
    assert.ok(labels[i].x - labels[i - 1].x >= MIN_LABEL_GAP);
  }
});

test('hour changes read HH:00 and ordinary bars read HH:MM', () => {
  const sparse = pickTimeLabels(bars(30, M5, 40), start - M5, M5, IST_OFFSET_MS);
  const texts = sparse.map((l) => l.text);
  assert.ok(texts.includes('16:00'));
  assert.ok(sparse.some((l) => /^\d\d:(?!00)\d\d$/.test(l.text)));
});

test('month and year changes outrank the date', () => {
  const day = INTERVAL_MS['1D'];
  const oct31 = Date.parse('2026-10-30T18:30:00.000Z'); // 31 Oct 00:00 IST
  const labels = pickTimeLabels(
    [0, 1, 2].map((i) => ({ t: oct31 + i * day, x: i * 80 })),
    oct31 - day,
    day,
    IST_OFFSET_MS,
  );
  assert.deepEqual(labels.map((l) => l.text), ['31 Oct', 'Nov', '2 Nov']);
  const dec31 = Date.parse('2026-12-30T18:30:00.000Z');
  const y = pickTimeLabels(
    [0, 1].map((i) => ({ t: dec31 + i * day, x: i * 80 })),
    dec31 - day,
    day,
    IST_OFFSET_MS,
  );
  assert.deepEqual(y.map((l) => l.text), ['31 Dec', '2027']);
});

test('1D charts never produce hour or minute labels', () => {
  const day = INTERVAL_MS['1D'];
  const labels = pickTimeLabels(bars(20, day, 80, Date.parse('2026-10-01T18:30:00.000Z')), null, day, IST_OFFSET_MS);
  assert.ok(labels.every((l) => !l.text.includes(':')));
});
