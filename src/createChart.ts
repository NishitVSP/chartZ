import { createChartCore } from './chart.ts';
import type { Chart, ChartOptions } from './core/types.ts';

/** Create a chart inside `container`. The container must have a size; the chart fills it. */
export function createChart(container: HTMLElement, options: ChartOptions): Chart {
  return createChartCore(container, options).chart;
}
