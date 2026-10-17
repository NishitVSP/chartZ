import test from 'node:test';
import assert from 'node:assert/strict';
import { FIB_LEVELS, MAX_DRAWINGS, MAX_NOTE_LENGTH, pointsNeeded, sanitizeDrawings } from '../src/core/drawings.ts';
import { PriceScale } from '../src/core/priceScale.ts';
import { CandleSeries } from '../src/core/series.ts';
import { bucketStart, INTERVAL_MS } from '../src/core/time.ts';
import { Viewport } from '../src/core/viewport.ts';
import { DrawController, createDrawState } from '../src/draw/controller.ts';
import { hitTest, noteSize, shapeOf } from '../src/draw/geometry.ts';
import { makeMapper } from '../src/draw/mapper.ts';

const M = INTERVAL_MS['1m'];
const t0 = bucketStart(Date.parse('2026-10-17T05:30:00.000Z'), M);

function world(n = 60) {
  const series = new CandleSeries();
  series.setData(
    Array.from({ length: n }, (_, i) => ({ t: t0 + i * M, o: 100, h: 102, l: 98, c: 100 + (i % 3) })),
    null,
    false,
  );
  const vp = new Viewport();
  vp.setPlot(0, 800);
  vp.setLastIndex(series.lastIndex());
  vp.goLive();
  const scale = new PriceScale();
  scale.setPane(0, 400);
  scale.setRange({ min: 90, max: 110 });
  return makeMapper({ series, vp, scale, intervalMs: M, bounds: { left: 0, right: 800, top: 0, bottom: 400 } });
}

test('sanitizeDrawings drops bad rows, repeated ids and extra points, and cuts long notes', () => {
  const good = { id: 'a', type: 'trend', color: '#fff', points: [{ t: 1, price: 2 }, { t: 3, price: 4 }, { t: 5, price: 6 }] };
  const out = sanitizeDrawings([
    good,
    { ...good }, // same id
    { id: 'b', type: 'trend', color: '#fff', points: [{ t: 1, price: 2 }] }, // one point short
    { id: 'c', type: 'hline', color: '#fff', points: [{ t: 1, price: NaN }] },
    { id: 'd', type: 'banana', color: '#fff', points: [{ t: 1, price: 2 }] },
    { id: 'e', type: 'note', color: '#fff', points: [{ t: 1, price: 2 }], text: 'x'.repeat(200) },
    { id: 'f', type: 'hline', points: [{ t: 1, price: 2 }] }, // no colour
    null,
    7,
  ]);
  assert.deepEqual(out.map((d) => d.id), ['a', 'e']);
  assert.equal(out[0].points.length, 2);
  assert.equal(out[1].text.length, MAX_NOTE_LENGTH);
});

test('sanitizeDrawings caps the list', () => {
  const many = Array.from({ length: MAX_DRAWINGS + 20 }, (_, i) => ({ id: `h${i}`, type: 'hline', color: '#fff', points: [{ t: 1, price: i + 1 }] }));
  assert.equal(sanitizeDrawings(many).length, MAX_DRAWINGS);
});

test('pointsNeeded: one tap for a line across or a note, two for the rest', () => {
  assert.equal(pointsNeeded('hline'), 1);
  assert.equal(pointsNeeded('note'), 1);
  for (const t of ['trend', 'ray', 'rect', 'fib', 'measure']) assert.equal(pointsNeeded(t), 2);
});

test('mapper: a time maps to its candle index and back, inside the data and beyond both ends', () => {
  const m = world();
  assert.equal(m.indexOfTime(t0 + 10 * M), 10);
  assert.equal(m.indexOfTime(t0 + 10 * M + M / 2), 10.5);
  assert.equal(m.timeOfIndex(10), t0 + 10 * M);
  assert.equal(m.indexOfTime(t0 + 70 * M), 70); // after the last candle
  assert.equal(m.timeOfIndex(70), t0 + 70 * M);
  assert.equal(m.indexOfTime(t0 - 5 * M), -5); // before the first
  assert.equal(m.timeOfIndex(-5), t0 - 5 * M);
});

test('mapper: a point under the pointer snaps to a candle, and px of it lands on that candle', () => {
  const m = world();
  const p = m.point(400.4, 100);
  const back = m.px(p);
  assert.ok(Math.abs(back.x - 400.4) <= 5, `${back.x}`); // within half a candle slot
  assert.ok(Math.abs(back.y - 100) < 1e-9);
  assert.equal((p.t - t0) % M, 0);
});

test('a time in a gap between slots maps to the next candle, not past it', () => {
  const series = new CandleSeries();
  series.setData([{ t: t0, o: 1, h: 2, l: 1, c: 1 }, { t: t0 + 10 * M, o: 1, h: 2, l: 1, c: 1 }], null, false);
  const vp = new Viewport();
  vp.setPlot(0, 800);
  vp.setLastIndex(1);
  const scale = new PriceScale();
  scale.setPane(0, 400);
  scale.setRange({ min: 0, max: 4 });
  const m = makeMapper({ series, vp, scale, intervalMs: M, bounds: { left: 0, right: 800, top: 0, bottom: 400 } });
  assert.equal(m.indexOfTime(t0 + 5 * M), 1);
});

const at = (m, i, price) => ({ t: m.timeOfIndex(i), price });

test('shapeOf: a horizontal line spans the plot; a ray runs on past its second point; a zone is a box', () => {
  const m = world();
  const h = shapeOf({ type: 'hline', points: [at(m, 30, 100)] }, m, 12);
  assert.deepEqual([h.segments[0].a.x, h.segments[0].b.x], [0, 800]);
  const ray = shapeOf({ type: 'ray', points: [at(m, 30, 100), at(m, 35, 102)] }, m, 12);
  assert.ok(ray.segments[0].b.x > 800);
  assert.ok(ray.segments[0].b.y < m.px(at(m, 35, 102)).y); // keeps climbing
  const back = shapeOf({ type: 'ray', points: [at(m, 35, 100), at(m, 30, 102)] }, m, 12);
  assert.ok(back.segments[0].b.x < 0); // pointing left runs off the left edge
  const rect = shapeOf({ type: 'rect', points: [at(m, 30, 104), at(m, 40, 96)] }, m, 12);
  assert.equal(rect.segments.length, 4);
  assert.equal(rect.handles.length, 2);
  assert.ok(rect.box.w > 0 && rect.box.h > 0);
});

test('shapeOf: Fibonacci levels run from 0 on the second point to 1 on the first', () => {
  const m = world();
  const shape = shapeOf({ type: 'fib', points: [{ t: t0, price: 108 }, { t: t0 + 10 * M, price: 100 }] }, m, 12);
  assert.equal(shape.fib.length, FIB_LEVELS.length);
  assert.equal(shape.fib[0].price, 100); // 0 on the second point
  assert.equal(shape.fib[6].price, 108); // 1 on the first
  assert.ok(Math.abs(shape.fib[4].price - (100 + 8 * 0.618)) < 1e-9);
  assert.ok(shape.fib.every((f) => f.seg.b.x === 800));
});

test('shapeOf: a note pins to its point and sizes its box to the words', () => {
  const m = world();
  const shape = shapeOf({ type: 'note', text: 'Buy here', points: [at(m, 30, 100)] }, m, 12);
  assert.equal(shape.note.box.w, noteSize('Buy here', 12).w);
  assert.ok(shape.note.box.y + shape.note.box.h < shape.note.pin.y); // the box sits above the point
});

test('shapeOf: a note near the right edge or the top moves its box so it stays on the plot', () => {
  const m = world();
  const right = shapeOf({ type: 'note', text: 'Long enough to overflow', points: [{ t: m.timeOfIndex(Math.round(m.indexAtX(780))), price: 100 }] }, m, 12);
  assert.ok(right.note.box.x + right.note.box.w <= 800);
  assert.ok(right.note.box.x < right.note.pin.x);
  const top = shapeOf({ type: 'note', text: 'Hi', points: [{ t: t0 + 30 * M, price: 109.9 }] }, m, 12);
  assert.ok(top.note.box.y >= 0);
});

test('hitTest: a line is hit within the tolerance only; a zone only by its edge; handles only when picked', () => {
  const m = world();
  const trend = { type: 'trend', points: [at(m, 20, 96), at(m, 40, 104)] };
  const a = m.px(trend.points[0]);
  const b = m.px(trend.points[1]);
  const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
  assert.equal(hitTest(trend, mid.x, mid.y + 4, 6, false, m, 12), 'body');
  assert.equal(hitTest(trend, mid.x, mid.y + 30, 6, false, m, 12), null);
  assert.equal(hitTest(trend, a.x, a.y, 6, false, m, 12), 'body'); // an end is on the line
  assert.deepEqual(hitTest(trend, a.x, a.y, 6, true, m, 12), { handle: 0 });
  const rect = { type: 'rect', points: [at(m, 20, 104), at(m, 40, 96)] };
  const inner = m.px(at(m, 30, 100));
  assert.equal(hitTest(rect, inner.x, inner.y, 6, false, m, 12), null);
  const edge = m.px(at(m, 30, 104));
  assert.equal(hitTest(rect, edge.x, edge.y, 6, false, m, 12), 'body');
});

function controllerWorld() {
  const m = world();
  const log = { changed: [], selection: [], progress: [], edit: [], redraws: 0 };
  let list = [];
  let clock = 1000;
  const state = createDrawState('#FF3D7F');
  const c = new DrawController(
    {
      drawings: () => list,
      store: (next) => {
        list = next;
      },
      mapper: () => m,
      fontSize: () => 12,
      now: () => clock,
      redraw: () => log.redraws++,
      changed: (l) => log.changed.push(l.length),
      selection: (id) => log.selection.push(id),
      progress: (p) => log.progress.push(p),
      edit: (d) => log.edit.push(d.id),
    },
    state,
  );
  const ptr = (id, x, y, type = 'mouse') => ({ id, type, x, y, button: 0 });
  return { m, c, log, state, list: () => list, tick: (ms) => (clock += ms), ptr };
}

test('hline: one click makes it, picks it and puts the tool away', () => {
  const w = controllerWorld();
  w.c.setTool('hline');
  assert.deepEqual(w.log.progress.at(-1), { tool: 'hline', placed: 0, needed: 1 });
  assert.equal(w.c.down(w.ptr(1, 300, 120)), true);
  assert.equal(w.c.up(w.ptr(1, 300, 120)), true);
  assert.equal(w.list().length, 1);
  assert.equal(w.list()[0].type, 'hline');
  assert.equal(w.list()[0].color, '#FF3D7F');
  assert.equal(w.state.tool, null);
  assert.equal(w.state.selectedId, w.list()[0].id);
  assert.equal(w.log.progress.at(-1), null);
  assert.deepEqual(w.log.changed, [1]);
});

test('trend line by two clicks: the first waits, the second finishes, a preview follows in between', () => {
  const w = controllerWorld();
  w.c.setTool('trend');
  assert.equal(w.c.down(w.ptr(1, 200, 250)), true);
  assert.equal(w.c.up(w.ptr(1, 200, 250)), true); // a click, not a drag: still waiting
  assert.equal(w.list().length, 0);
  assert.equal(w.state.pending.length, 1);
  assert.deepEqual(w.log.progress.at(-1), { tool: 'trend', placed: 1, needed: 2 });
  assert.equal(w.c.move(w.ptr(1, 400, 150)), false); // hovering is never owned: the crosshair keeps working
  assert.ok(w.state.preview);
  w.c.down(w.ptr(2, 400, 150));
  w.c.up(w.ptr(2, 400, 150));
  assert.equal(w.list().length, 1);
  assert.equal(w.list()[0].points.length, 2);
  assert.ok(w.list()[0].points[1].t > w.list()[0].points[0].t);
});

test('trend line by dragging: press, drag, release finishes it', () => {
  const w = controllerWorld();
  w.c.setTool('trend');
  w.c.down(w.ptr(1, 200, 250));
  assert.equal(w.c.move(w.ptr(1, 300, 200)), true);
  w.c.up(w.ptr(1, 300, 200));
  assert.equal(w.list().length, 1);
});

test('Escape backs out one step at a time: the half-made line, the tool, the pick', () => {
  const w = controllerWorld();
  w.c.setTool('rect');
  w.c.down(w.ptr(1, 200, 250));
  w.c.up(w.ptr(1, 200, 250));
  assert.equal(w.c.key('Escape'), true); // starts the rectangle over
  assert.equal(w.state.pending.length, 0);
  assert.equal(w.state.tool, 'rect');
  assert.equal(w.c.key('Escape'), true);
  assert.equal(w.state.tool, null);
  assert.equal(w.c.key('Escape'), false); // nothing left: the key belongs to whoever holds the chart
});

test('with no tool, a press on empty chart is not drawing business, and lets go of a pick', () => {
  const w = controllerWorld();
  w.c.setTool('hline');
  w.c.down(w.ptr(1, 300, 120));
  w.c.up(w.ptr(1, 300, 120));
  assert.ok(w.state.selectedId);
  assert.equal(w.c.down(w.ptr(2, 600, 380)), false); // far from the line: the chart pans
  assert.equal(w.state.selectedId, null);
});

test('pressing on a drawing picks it, dragging moves it, and the end of the drag reports one change', () => {
  const w = controllerWorld();
  w.c.setTool('trend');
  const a = w.m.px(w.m.point(300, 250));
  w.c.down(w.ptr(1, 300, 250));
  w.c.move(w.ptr(1, 500, 150));
  w.c.up(w.ptr(1, 500, 150));
  const before = w.list()[0].points.map((p) => ({ ...p }));
  w.c.select(null);
  w.log.changed.length = 0;
  assert.equal(w.c.down(w.ptr(2, 400, 200)), true); // on the line
  w.c.move(w.ptr(2, 440, 230));
  assert.equal(w.log.changed.length, 0); // not while dragging
  w.c.up(w.ptr(2, 440, 230));
  assert.deepEqual(w.log.changed, [1]);
  const after = w.list()[0].points;
  assert.ok(after[0].t > before[0].t && after[1].t > before[1].t); // both ends moved right
  assert.ok(after[0].price < before[0].price); // and down
  assert.ok(a);
});

test('dragging a handle moves only that point', () => {
  const w = controllerWorld();
  w.c.setTool('trend');
  w.c.down(w.ptr(1, 300, 250));
  w.c.move(w.ptr(1, 500, 150));
  w.c.up(w.ptr(1, 500, 150));
  const [p0, p1] = w.list()[0].points.map((p) => ({ ...p }));
  const h = w.m.px(p1);
  assert.equal(w.c.down(w.ptr(2, h.x, h.y)), true);
  w.c.move(w.ptr(2, h.x + 80, h.y - 40));
  w.c.up(w.ptr(2, h.x + 80, h.y - 40));
  const [q0, q1] = w.list()[0].points;
  assert.deepEqual(q0, p0);
  assert.ok(q1.t > p1.t && q1.price > p1.price);
});

test('a horizontal line only moves up and down', () => {
  const w = controllerWorld();
  w.c.setTool('hline');
  w.c.down(w.ptr(1, 300, 120));
  w.c.up(w.ptr(1, 300, 120));
  const before = { ...w.list()[0].points[0] };
  w.c.select(null);
  w.c.down(w.ptr(2, 100, 120));
  w.c.move(w.ptr(2, 160, 90));
  w.c.up(w.ptr(2, 160, 90));
  const after = w.list()[0].points[0];
  assert.equal(after.t, before.t);
  assert.ok(after.price > before.price);
});

test('Delete removes the picked drawing; Delete with nothing picked is not used', () => {
  const w = controllerWorld();
  assert.equal(w.c.key('Delete'), false);
  w.c.setTool('hline');
  w.c.down(w.ptr(1, 300, 120));
  w.c.up(w.ptr(1, 300, 120));
  assert.equal(w.c.key('Delete'), true);
  assert.equal(w.list().length, 0);
  assert.equal(w.state.selectedId, null);
});

test('a note asks for its words when made and when double-tapped, with Note as the placeholder', () => {
  const w = controllerWorld();
  w.c.setTool('note');
  w.c.down(w.ptr(1, 300, 200, 'touch'));
  w.c.up(w.ptr(1, 300, 200, 'touch'));
  const id = w.list()[0].id;
  assert.equal(w.list()[0].text, 'Note');
  assert.deepEqual(w.log.edit, [id]);
  w.c.update(id, { text: 'Support' });
  assert.equal(w.list()[0].text, 'Support');
  const pin = w.m.px(w.list()[0].points[0]);
  for (let i = 0; i < 2; i++) {
    w.c.down(w.ptr(10 + i, pin.x, pin.y, 'touch'));
    w.c.up(w.ptr(10 + i, pin.x, pin.y, 'touch'));
    w.tick(120);
  }
  assert.deepEqual(w.log.edit, [id, id]);
});

test('the ruler is shown until the next one and is never stored', () => {
  const w = controllerWorld();
  w.c.setTool('measure');
  w.c.down(w.ptr(1, 200, 250));
  w.c.move(w.ptr(1, 400, 150));
  w.c.up(w.ptr(1, 400, 150));
  assert.ok(w.state.measure);
  assert.equal(w.list().length, 0);
  assert.equal(w.state.tool, 'measure'); // stays armed for the next measurement
  assert.equal(w.c.key('Escape'), true);
  assert.equal(w.state.tool, null);
});

test('presses outside the plot (axes, sub panes) are left to the chart', () => {
  const w = controllerWorld();
  w.c.setTool('hline');
  assert.equal(w.c.down(w.ptr(1, 850, 100)), false);
  assert.equal(w.c.down(w.ptr(2, 100, 450)), false);
  assert.equal(w.list().length, 0);
});

test('setColor recolours the picked drawing and sets the next one; replace restores a list and clears the rest', () => {
  const w = controllerWorld();
  w.c.setTool('hline');
  w.c.down(w.ptr(1, 300, 120));
  w.c.up(w.ptr(1, 300, 120));
  w.c.setColor('#3EE89A');
  assert.equal(w.list()[0].color, '#3EE89A');
  assert.equal(w.state.color, '#3EE89A');
  w.c.replace([{ id: 'x', type: 'hline', color: '#fff', points: [{ t: t0, price: 100 }] }, { id: 'bad' }]);
  assert.deepEqual(w.list().map((d) => d.id), ['x']);
  assert.equal(w.state.selectedId, null);
  assert.equal(w.state.tool, null);
});

test('at the limit a new drawing is refused instead of growing the list', () => {
  const w = controllerWorld();
  w.c.replace(Array.from({ length: MAX_DRAWINGS }, (_, i) => ({ id: `h${i}`, type: 'hline', color: '#fff', points: [{ t: t0, price: 90 + i / 10 }] })));
  w.c.setTool('hline');
  w.c.down(w.ptr(1, 300, 120));
  w.c.up(w.ptr(1, 300, 120));
  assert.equal(w.list().length, MAX_DRAWINGS);
});
