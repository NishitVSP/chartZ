import { createChartCore } from './chart.ts';
import type { Chart, ChartOptions } from './core/types.ts';
import { attachInteraction } from './interact/attach.ts';

/** Create a chart inside `container`. The container must have a size; the chart fills it. */
export function createChart(container: HTMLElement, options: ChartOptions): Chart {
  const { chart, host } = createChartCore(container, options);
  attachInteraction(host);
  return chart;
}
