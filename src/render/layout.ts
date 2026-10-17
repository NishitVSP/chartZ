import type { Layout } from './frame.ts';

export const TIME_AXIS_HEIGHT = 22;
export const MIN_AXIS_WIDTH = 56;

/** Pane rectangles: price axis on the right, time axis at the bottom, sub panes under the main pane. */
export function computeLayout(width: number, height: number, axisWidth: number, subCount: number): Layout {
  const axisW = Math.max(MIN_AXIS_WIDTH, Math.ceil(axisWidth));
  const avail = Math.max(0, height - TIME_AXIS_HEIGHT);
  const share = width < 360 ? 0.18 : 0.22;
  let subH = subCount > 0 ? Math.max(64, Math.round(avail * share)) : 0;
  if (subCount * subH > avail * 0.7) subH = Math.floor((avail * 0.7) / subCount);
  const mainH = avail - subCount * subH;
  const subs = [];
  for (let i = 0; i < subCount; i++) subs.push({ top: mainH + i * subH, height: subH });
  return {
    width,
    height,
    plotLeft: 0,
    plotRight: Math.max(0, width - axisW),
    mainTop: 0,
    mainHeight: mainH,
    axisWidth: axisW,
    timeTop: avail,
    timeHeight: TIME_AXIS_HEIGHT,
    subs,
  };
}
