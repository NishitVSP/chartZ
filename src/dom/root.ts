import type { ChartTheme } from '../core/types.ts';
import { Legend } from './legend.ts';

export interface ChartDom {
  root: HTMLDivElement;
  mainCanvas: HTMLCanvasElement;
  overlayCanvas: HTMLCanvasElement;
  legend: Legend;
}

/** The chart's DOM: a focusable root with two stacked canvases and the legend. Square, no borders. */
export function buildDom(doc: Document, theme: ChartTheme): ChartDom {
  const root = doc.createElement('div');
  root.style.cssText =
    'position:relative;width:100%;height:100%;overflow:hidden;outline:none;touch-action:pan-y;user-select:none;-webkit-user-select:none';
  root.tabIndex = 0;
  root.setAttribute('role', 'img');
  const mainCanvas = doc.createElement('canvas');
  const overlayCanvas = doc.createElement('canvas');
  for (const c of [mainCanvas, overlayCanvas]) {
    c.style.position = 'absolute';
    c.style.left = '0';
    c.style.top = '0';
    c.style.pointerEvents = 'none';
  }
  const legend = new Legend(doc, theme);
  root.append(mainCanvas, overlayCanvas, legend.el);
  return { root, mainCanvas, overlayCanvas, legend };
}
