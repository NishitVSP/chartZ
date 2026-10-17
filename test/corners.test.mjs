import test, { afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createChartCore } from '../src/chart.ts';
import { zuttoraTheme } from '../src/theme.ts';
import { bucketStart, INTERVAL_MS, IST_OFFSET_MS } from '../src/core/time.ts';
import { fakeDom, installBrowserGlobals } from './helpers/fakes.mjs';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);
const cleanups = [];
afterEach(() => {
  for (const fn of cleanups.splice(0)) fn();
});

const ROUND = ['arc', 'arcTo', 'roundRect', 'ellipse', 'bezierCurveTo', 'quadraticCurveTo'];

for (const type of ['candles', 'heikinAshi', 'line', 'area']) {
  test(`${type}: a frame with every feature on never rounds anything`, () => {
    const env = installBrowserGlobals();
    const dom = fakeDom({ width: 700, height: 360 });
    const { chart, host } = createChartCore(dom.container, {
      intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, minMove: 0.05, type,
      theme: zuttoraTheme, reducedMotion: false, now: () => t0 + 100 * M + 5_000,
    });
    cleanups.push(() => {
      chart.destroy();
      env.restore();
    });
    const rows = Array.from({ length: 100 }, (_, i) => {
      const o = 100 + Math.sin(i / 4) * 3;
      return { t: t0 + i * M, o, h: o + 1.5, l: o - 1.5, c: o + Math.cos(i / 3) };
    });
    chart.setData(rows, { t: t0 + 100 * M, o: 101, h: 102, l: 100, c: 101.5 }, true);
    chart.setPriceLines([
      { id: 'e', price: 101, label: 'Entry 101.00', color: '#fff', style: 'solid' },
      { id: 't', price: 103, label: 'Target 103.00', color: '#3EE89A', style: 'dashed' },
      { id: 's', price: 50, label: 'Stop 50.00', color: '#FF9640', style: 'dotted' },
    ]);
    chart.setMarkers([
      { id: 'b', t: t0 + 95 * M, price: 100, kind: 'buy', label: 'B', tooltip: 'Bought' },
      { id: 's', t: t0 + 98 * M, price: 102, kind: 'sell', label: 'S' },
    ]);
    chart.applyTick(102.5, t0 + 100 * M + 2_000); // starts a pulse on line and area
    env.flush();
    host.setCrosshair({ x: host.state.vp.x(90), y: 120 });
    env.flush();
    const canvases = dom.container.children[0].children.filter((c) => c.tag === 'canvas');
    assert.equal(canvases.length, 2);
    let drawn = 0;
    for (const c of canvases) {
      for (const op of c.ctx.ops) {
        drawn++;
        assert.ok(!ROUND.includes(op[0]), `${type}: ${op[0]} was called`);
      }
    }
    assert.ok(drawn > 100);
  });
}

test('no rounded CSS anywhere in the DOM the chart adds', () => {
  const env = installBrowserGlobals();
  const dom = fakeDom();
  const { chart } = createChartCore(dom.container, {
    intervalMs: M, tzOffsetMs: IST_OFFSET_MS, priceDecimals: 2, theme: zuttoraTheme, reducedMotion: true,
  });
  cleanups.push(() => {
    chart.destroy();
    env.restore();
  });
  const walk = (el) => {
    assert.ok(!/radius/i.test(el.style.cssText), 'border-radius in cssText');
    for (const k of Object.keys(el.style)) assert.ok(!/radius/i.test(k), `style.${k}`);
    el.children.forEach(walk);
  };
  walk(dom.container);
});
