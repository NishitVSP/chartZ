import test from 'node:test';
import assert from 'node:assert/strict';
import { Bollinger, Ema, Macd, makeCalc, Rsi, Sma } from '../src/core/indicators.ts';
import { IndicatorSet } from '../src/core/indicatorSet.ts';
import { CandleSeries } from '../src/core/series.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';

const near = (a, b, eps = 1e-9) => assert.ok(Math.abs(a - b) < eps, `${a} vs ${b}`);
const full = (calc, closes) => {
  calc.computeFrom(closes, 0);
  return calc;
};
const same = (a, b) => {
  assert.equal(a.length, b.length);
  a.forEach((v, i) => (v === null || b[i] === null ? assert.equal(v, b[i]) : near(v, b[i])));
};

test('sma: mean of the last period closes, null while warming up', () => {
  assert.deepEqual(full(new Sma(3), [1, 2, 3, 4, 5]).values, [null, null, 2, 3, 4]);
  assert.deepEqual(full(new Sma(1), [4, 5]).values, [4, 5]);
});

test('ema: seeded with the SMA of the first period, then k = 2 / (period + 1)', () => {
  const v = full(new Ema(3), [10, 11, 12, 13, 15, 14]).values;
  assert.deepEqual(v.slice(0, 2), [null, null]);
  near(v[2], 11);
  near(v[3], 12);
  near(v[4], 13.5);
  near(v[5], 13.75);
});

test('bollinger: middle is the SMA, bands are stdDev population deviations away', () => {
  const b = full(new Bollinger(3, 2), [1, 2, 3, 4]);
  assert.deepEqual(b.mid.slice(0, 2), [null, null]);
  near(b.mid[2], 2);
  near(b.upper[2], 2 + 2 * Math.sqrt(2 / 3));
  near(b.lower[2], 2 - 2 * Math.sqrt(2 / 3));
  near(b.mid[3], 3);
});

test('rsi: Wilder smoothing on a hand-worked table', () => {
  const v = full(new Rsi(3), [10, 11, 10, 11, 12, 11]).values;
  assert.deepEqual(v.slice(0, 3), [null, null, null]);
  near(v[3], 100 - 100 / 3); // avg gain 2/3, avg loss 1/3: RS 2
  near(v[4], 100 - 100 / 4.5); // gain 7/9, loss 2/9: RS 3.5
  near(v[5], 100 - 100 / (1 + (14 / 27) / (13 / 27)));
});

test('rsi: a flat market reads 50 and a market that only rises reads 100', () => {
  assert.equal(full(new Rsi(3), [5, 5, 5, 5, 5]).values[4], 50);
  assert.equal(full(new Rsi(3), [1, 2, 3, 4, 5]).values[4], 100);
});

test('macd: fast EMA minus slow EMA, signal is the EMA of that, histogram the difference', () => {
  const m = full(new Macd(2, 3, 2), [1, 2, 3, 4, 5, 6]);
  assert.deepEqual(m.macd.slice(0, 2), [null, null]);
  for (let i = 2; i < 6; i++) near(m.macd[i], 0.5);
  assert.deepEqual(m.lines.signal.slice(0, 3), [null, null, null]);
  near(m.lines.signal[3], 0.5);
  near(m.hist[3], 0);
  near(m.hist[5], 0);
});

test('periods below 1 or not whole are made sane instead of looping or returning NaN', () => {
  assert.deepEqual(full(new Sma(0), [3, 4]).values, [3, 4]);
  assert.ok(full(new Sma(2.9), [1, 2, 3]).values.every((v) => v === null || Number.isFinite(v)));
});

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);
const SPECS = [
  { id: 'sma', type: 'sma', period: 20, color: '#1' },
  { id: 'ema', type: 'ema', period: 20, color: '#2' },
  { id: 'bb', type: 'bollinger', period: 20, stdDev: 2, color: '#3' },
  { id: 'rsi', type: 'rsi', period: 14, color: '#4' },
  { id: 'macd', type: 'macd', fast: 12, slow: 26, signal: 9, color: '#5', signalColor: '#6' },
];

test('after 1,000 random ticks (slots closing along the way) every line equals a full recalculation', () => {
  let seed = 12345;
  const rand = () => (seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296;
  const series = new CandleSeries();
  const set = new IndicatorSet();
  series.setData([], null, false);
  set.setSpecs(SPECS, series);
  let price = 200;
  let time = t0;
  for (let n = 0; n < 1000; n++) {
    price = Math.max(1, price + (rand() - 0.5) * 4);
    time += Math.floor(rand() * 40_000); // about every second tick starts a new slot
    set.onTick(series, series.applyTick(price, time, M, IST_OFFSET_MS));
    if (n % 250 === 249) check();
  }
  check();
  function check() {
    const fresh = new IndicatorSet();
    fresh.setSpecs(SPECS, series);
    assert.ok(series.count > 50);
    set.entries.forEach((e, i) => {
      for (const name of Object.keys(e.calc.lines)) same(e.calc.lines[name], fresh.entries[i].calc.lines[name]);
    });
  }
});

test('setSpecs keeps an unchanged indicator, rebuilds one whose numbers changed, and drops the rest', () => {
  const series = new CandleSeries();
  series.setData(
    Array.from({ length: 40 }, (_, i) => ({ t: t0 + i * M, o: 10, h: 12, l: 9, c: 10 + (i % 5) })),
    null,
    false,
  );
  const set = new IndicatorSet();
  set.setSpecs([SPECS[0], SPECS[3]], series);
  const [sma, rsi] = set.entries.map((e) => e.calc);
  set.setSpecs([{ ...SPECS[0], color: '#new' }, { ...SPECS[3], period: 5 }, SPECS[1]], series);
  assert.equal(set.entries[0].calc, sma); // a colour change keeps the state
  assert.equal(set.entries[0].spec.color, '#new');
  assert.notEqual(set.entries[1].calc, rsi); // a new period rebuilds it
  assert.equal(set.entries[2].spec.id, 'ema');
  assert.equal(set.subCount, 1);
  set.setSpecs([], series);
  assert.equal(set.entries.length, 0);
});

test('duplicate ids are ignored and at most eight indicators are kept', () => {
  const set = new IndicatorSet();
  const series = new CandleSeries();
  set.setSpecs([SPECS[0], { ...SPECS[1], id: 'sma' }], series);
  assert.equal(set.entries.length, 1);
  set.setSpecs(Array.from({ length: 12 }, (_, i) => ({ id: `s${i}`, type: 'sma', period: 2 + i, color: '#0' })), series);
  assert.equal(set.entries.length, 8);
});

test('makeCalc builds every type', () => {
  for (const spec of SPECS) assert.ok(makeCalc(spec).lines);
});
