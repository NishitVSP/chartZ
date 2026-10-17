import test from 'node:test';
import assert from 'node:assert/strict';
import { CandleSeries } from '../src/core/series.ts';
import { PriceScale } from '../src/core/priceScale.ts';
import { Viewport } from '../src/core/viewport.ts';
import { SeriesBars } from '../src/render/bars.ts';
import { drawCandles, bodyWidth } from '../src/render/drawCandles.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { recordingCtx, count } from './helpers/fakes.mjs';

const M = 60_000;
function frameOf(candles, { style = 'hollowUp', spacing = 8, last = candles.length - 1 } = {}) {
  const series = new CandleSeries();
  series.setData(candles, null, false);
  const vp = new Viewport();
  vp.setPlot(0, 400);
  vp.setLastIndex(series.lastIndex());
  vp.setBarSpacing(spacing);
  vp.setRightIndex(last);
  const scale = new PriceScale();
  scale.setPane(0, 300);
  scale.setRange({ min: 0, max: 100 });
  return {
    theme: zuttoraTheme, vp, scale, series, source: new SeriesBars(series), candleStyle: style,
    layout: { width: 456, height: 322, plotLeft: 0, plotRight: 400, mainTop: 0, mainHeight: 300, axisWidth: 56, timeTop: 300, timeHeight: 22, subs: [] },
  };
}
const up = (i) => ({ t: i * M, o: 40, h: 60, l: 35, c: 55 });
const down = (i) => ({ t: i * M, o: 55, h: 60, l: 35, c: 40 });

test('3 up and 2 down candles make exactly four paths', () => {
  const f = frameOf([up(0), down(1), up(2), down(3), up(4)]);
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  assert.equal(count(ctx, 'beginPath'), 4);
});

test('hollow-up: rising bodies are outlined, falling bodies are filled', () => {
  const f = frameOf([up(0), down(1), up(2), down(3), up(4)]);
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  assert.equal(count(ctx, 'fill'), 1); // falling bodies only
  assert.equal(count(ctx, 'stroke'), 3); // two wick paths + rising outlines
  assert.equal(count(ctx, 'rect'), 5);
});

test('filled style fills both kinds of body', () => {
  const f = frameOf([up(0), down(1), up(2)], { style: 'filled' });
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  assert.equal(count(ctx, 'fill'), 2);
  assert.equal(count(ctx, 'stroke'), 2);
});

test('wicks stop at the body so a hollow body stays empty', () => {
  const f = frameOf([up(0)]);
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  const moves = ctx.ops.filter((o) => o[0] === 'moveTo' || o[0] === 'lineTo');
  // upper wick: high -> body top; lower wick: body bottom -> low
  assert.equal(moves.length, 4);
  const [, , yHigh] = moves[0];
  const [, , yBodyTop] = moves[1];
  assert.ok(yHigh < yBodyTop);
});

test('below 3 px of spacing only the high-low wick is drawn', () => {
  const f = frameOf([up(0), down(1), up(2)], { spacing: 2 });
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  assert.equal(count(ctx, 'rect'), 0);
  assert.equal(count(ctx, 'fill'), 0);
});

test('nothing is drawn outside the visible range', () => {
  const many = Array.from({ length: 300 }, (_, i) => up(i));
  const f = frameOf(many, { spacing: 8, last: 299 });
  const ctx = recordingCtx();
  drawCandles(ctx, f);
  const xs = ctx.ops.filter((o) => o[0] === 'rect').map((o) => o[1]);
  assert.ok(xs.length > 40 && xs.length < 60, `drew ${xs.length} bodies`); // 400 px / 8 px, plus the edges
  for (const x of xs) assert.ok(x > -10 && x < 410);
});

test('body width is odd and about 70 % of the spacing', () => {
  assert.equal(bodyWidth(8), 5);
  assert.equal(bodyWidth(10), 7);
  assert.equal(bodyWidth(48), 33);
  assert.equal(bodyWidth(3), 1);
  for (let s = 2; s <= 48; s += 0.5) assert.equal(bodyWidth(s) % 2, 1);
});
