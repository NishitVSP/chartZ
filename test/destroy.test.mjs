import test from 'node:test';
import assert from 'node:assert/strict';
import { createChartCore } from '../src/chart.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';
import { fakeDom, installBrowserGlobals } from './helpers/fakes.mjs';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);

test('destroy removes every node, listener and timer, and later calls do nothing', () => {
  const env = installBrowserGlobals();
  try {
    const dom = fakeDom();
    const { chart, host } = createChartCore(dom.container, {
      intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, theme: zuttoraTheme, reducedMotion: true,
    });
    const rows = Array.from({ length: 30 }, (_, i) => ({ t: t0 + i * M, o: 10, h: 11, l: 9, c: 10.5 }));
    chart.setData(rows, null, false);
    env.flush();
    assert.equal(dom.container.children.length, 1);
    assert.equal(dom.doc.listenerCount(), 1); // visibilitychange
    assert.equal(env.liveIntervals(), 1); // the countdown timer
    let removed = 0;
    host.addDisposer(() => removed++);
    let events = 0;
    chart.on('candleClosed', () => events++);

    chart.destroy();
    chart.destroy(); // twice is fine
    assert.equal(dom.container.children.length, 0);
    assert.equal(dom.doc.listenerCount(), 0);
    assert.equal(env.liveIntervals(), 0);
    assert.equal(removed, 1);
    assert.equal(env.pending(), 0);

    chart.applyTick(11, t0 + 31 * M);
    chart.applyTick(12, t0 + 32 * M);
    chart.setData(rows, null, false);
    chart.prependData([], false);
    chart.setPriceLines([]);
    chart.setMarkers([]);
    chart.scrollToLive();
    chart.fitAll();
    assert.equal(env.pending(), 0, 'a destroyed chart asked for a frame');
    assert.equal(events, 0);
    assert.equal(host.state.series.forming, null);
  } finally {
    env.restore();
  }
});

test('a chart destroyed before its first frame never draws', () => {
  const env = installBrowserGlobals();
  try {
    const dom = fakeDom();
    const { chart } = createChartCore(dom.container, {
      intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, theme: zuttoraTheme, reducedMotion: true,
    });
    chart.destroy();
    assert.equal(env.flush(), 0);
  } finally {
    env.restore();
  }
});
