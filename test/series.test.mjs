import test from 'node:test';
import assert from 'node:assert/strict';
import { CandleSeries, MAX_CLOSED } from '../src/core/series.ts';
import { INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';

const M = INTERVAL_MS['1m'];
const base = Date.parse('2026-10-17T05:30:00.000Z');
const k = (i, o = 10, h = 12, l = 9, c = 11) => ({ t: base + i * M, o, h, l, c });
const quiet = (fn) => {
  const warn = console.warn;
  console.warn = () => {};
  try { return fn(); } finally { console.warn = warn; }
};

test('setData keeps good rows and drops bad ones', () => {
  const s = new CandleSeries();
  quiet(() => s.setData(
    [k(0), k(1, 10, 8, 9, 11) /* h < max(o,c) */, k(2), k(2) /* duplicate t */, k(1) /* not increasing */, { ...k(3), c: NaN }],
    null,
    true,
  ));
  assert.deepEqual(s.t, [base, base + 2 * M]);
  assert.equal(s.hasMore, true);
  assert.equal(s.count, 2);
});

test('forming must be newer than the last closed', () => {
  const s = new CandleSeries();
  quiet(() => s.setData([k(0), k(1)], k(1), false));
  assert.equal(s.forming, null);
  s.setData([k(0), k(1)], k(2), false);
  assert.equal(s.forming.t, base + 2 * M);
  assert.equal(s.lastIndex(), 2);
  assert.equal(s.candleAt(2).t, base + 2 * M);
});

test('prependData adds only older, valid candles and reports the count', () => {
  const s = new CandleSeries();
  s.setData([k(5), k(6)], null, true);
  const added = quiet(() => s.prependData([k(2), k(3), k(5) /* not older */], false));
  assert.equal(added, 2);
  assert.deepEqual(s.t, [2, 3, 5, 6].map((i) => base + i * M));
  assert.equal(s.hasMore, false);
});

test('cap at 5000 closed candles keeps the newest and stops paging', () => {
  const s = new CandleSeries();
  const newer = [];
  for (let i = 4200; i < 5100; i++) newer.push(k(i));
  s.setData(newer, null, true);
  const older = [];
  for (let i = 0; i < 4200; i++) older.push(k(i));
  const added = s.prependData(older, true);
  assert.equal(s.closedCount, MAX_CLOSED);
  assert.equal(added, MAX_CLOSED - 900);
  assert.equal(s.hasMore, false);
  assert.equal(s.t[0], base + (4200 - added) * M); // the newest of the older ones
});

test('replaceClosed overwrites known t and ignores unknown t', () => {
  const s = new CandleSeries();
  s.setData([k(0), k(1), k(2)], null, false);
  const n = s.replaceClosed([k(1, 20, 25, 18, 22), k(9)]);
  assert.equal(n, 1);
  assert.deepEqual(s.candleAt(1), k(1, 20, 25, 18, 22));
  assert.equal(s.closedCount, 3);
});

const tick = (s, price, ms) => s.applyTick(price, ms, M, IST_OFFSET_MS);

test('applyTick: bad prices are ignored', () => {
  const s = new CandleSeries();
  assert.equal(tick(s, 0, base).kind, 'ignored');
  assert.equal(tick(s, NaN, base).kind, 'ignored');
  assert.equal(tick(s, -1, base).kind, 'ignored');
  assert.equal(s.count, 0);
});

test('applyTick: first tick starts a forming candle', () => {
  const s = new CandleSeries();
  assert.equal(tick(s, 100, base + 5000).kind, 'started');
  assert.deepEqual(s.forming, { t: base, o: 100, h: 100, l: 100, c: 100 });
});

test('applyTick: same slot updates h, l, c and keeps o', () => {
  const s = new CandleSeries();
  tick(s, 100, base + 1000);
  assert.equal(tick(s, 103, base + 2000).kind, 'updated');
  tick(s, 98, base + 3000);
  tick(s, 101, base + 4000);
  assert.deepEqual(s.forming, { t: base, o: 100, h: 103, l: 98, c: 101 });
});

test('applyTick: a newer slot closes the forming candle and starts the next', () => {
  const s = new CandleSeries();
  tick(s, 100, base + 1000);
  tick(s, 105, base + 2000);
  const r = tick(s, 106, base + M + 10);
  assert.equal(r.kind, 'closed');
  assert.deepEqual(r.closed, { t: base, o: 100, h: 105, l: 100, c: 105 });
  assert.equal(r.shifted, 0);
  assert.deepEqual(s.forming, { t: base + M, o: 106, h: 106, l: 106, c: 106 });
  assert.equal(s.closedCount, 1);
});

test('applyTick: a late tick for an older slot is ignored', () => {
  const s = new CandleSeries();
  tick(s, 100, base + M + 1000);
  assert.equal(tick(s, 50, base + 1000).kind, 'ignored');
  assert.equal(s.forming.l, 100);
});

test('applyTick: skipped slots are not fabricated', () => {
  const s = new CandleSeries();
  tick(s, 100, base);
  tick(s, 101, base + 3 * M);
  assert.deepEqual(s.t, [base]);
  assert.equal(s.forming.t, base + 3 * M);
});

test('applyTick with no forming candle ignores slots at or before the last closed one', () => {
  const s = new CandleSeries();
  s.setData([k(0), k(1)], null, false);
  assert.equal(tick(s, 100, base + M + 5).kind, 'ignored');
  assert.equal(tick(s, 100, base + 2 * M + 5).kind, 'started');
});

test('trimming past the cap reports how many candles were shifted', () => {
  const s = new CandleSeries();
  const rows = [];
  for (let i = 0; i < MAX_CLOSED; i++) rows.push(k(i));
  s.setData(rows, k(MAX_CLOSED), true);
  const r = tick(s, 100, base + (MAX_CLOSED + 1) * M);
  assert.equal(r.kind, 'closed');
  assert.equal(r.shifted, 1);
  assert.equal(s.closedCount, MAX_CLOSED);
  assert.equal(s.hasMore, false);
  assert.equal(s.t[0], base + M);
});

test('visibleExtremes and indexAtTime include the forming candle', () => {
  const s = new CandleSeries();
  s.setData([k(0, 10, 12, 9, 11), k(1, 11, 15, 10, 14)], k(2, 14, 14, 7, 8), false);
  assert.deepEqual(s.visibleExtremes(0, 2), { min: 7, max: 15 });
  assert.deepEqual(s.visibleExtremes(0, 1), { min: 9, max: 15 });
  assert.equal(s.visibleExtremes(5, 9), null);
  assert.equal(s.indexAtTime(base + 30_000), 0);
  assert.equal(s.indexAtTime(base + 2 * M + 1), 2);
  assert.equal(s.indexAtTime(base - 1), -1);
});
