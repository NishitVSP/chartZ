import type { Drawing, DrawingTool } from './core/drawings.ts';
import type { Emitter } from './core/emitter.ts';
import type { Chart, ChartEvents } from './core/types.ts';
import { DrawController } from './draw/controller.ts';
import type { ChartState } from './chartState.ts';
import { mapperOf } from './render/drawDrawings.ts';
import type { Frame } from './render/frame.ts';

export interface DrawApiDeps {
  s: ChartState;
  root: HTMLElement;
  events: Emitter<ChartEvents>;
  invalidate(layer: 'main' | 'overlay'): void;
  lastFrame(): Frame | null;
  now(): number;
  isDestroyed(): boolean;
}

type DrawMethods = Pick<
  Chart,
  'setDrawingTool' | 'setDrawings' | 'getDrawings' | 'updateDrawing' | 'deleteSelected' | 'clearDrawings' | 'setDrawingColor'
>;

/** The drawing controller wired to the chart's state, events and canvas, and the public methods that reach it. */
export function createDrawApi(d: DrawApiDeps): { controller: DrawController; methods: DrawMethods } {
  const { s } = d;
  // A finger that picks or draws must not scroll the page; otherwise the page keeps its vertical scroll.
  const syncTouch = (): void => d.root.style.setProperty('touch-action', s.draw.tool || s.draw.selectedId ? 'none' : 'pan-y');

  const controller = new DrawController(
    {
      drawings: () => s.drawings,
      store: (next: Drawing[]) => {
        s.drawings = next;
      },
      mapper: () => {
        const f = d.lastFrame();
        return f ? mapperOf(f) : null;
      },
      fontSize: () => s.options.theme.fontSize,
      now: d.now,
      redraw: () => d.invalidate('overlay'),
      changed: (list) => d.events.emit('drawingsChange', list),
      selection: (id) => {
        syncTouch();
        d.events.emit('selectionChange', id);
      },
      progress: (info) => {
        syncTouch();
        d.events.emit('drawProgress', info);
      },
      edit: (drawing) => d.events.emit('drawingEdit', drawing),
    },
    s.draw,
  );

  const methods: DrawMethods = {
    setDrawingTool(tool: DrawingTool | null) {
      if (!d.isDestroyed()) controller.setTool(tool);
    },
    setDrawings(list) {
      if (!d.isDestroyed()) controller.replace(list);
    },
    getDrawings() {
      return s.drawings.map((x) => ({ ...x, points: x.points.map((p) => ({ ...p })) }));
    },
    updateDrawing(id, patch) {
      if (!d.isDestroyed()) controller.update(id, patch);
    },
    deleteSelected() {
      if (!d.isDestroyed()) controller.deleteSelected();
    },
    clearDrawings() {
      if (!d.isDestroyed()) controller.clear();
    },
    setDrawingColor(color) {
      if (!d.isDestroyed()) controller.setColor(color);
    },
  };
  return { controller, methods };
}
