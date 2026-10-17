import type { ChartTheme } from './core/types.ts';

/** Zuttora's palette (frontend globals.css tokens). Zuttora swaps in the resolved `--font-data` family. */
export const zuttoraTheme: ChartTheme = {
  background: '#12100E', // --peat
  text: '#F3EDE2', // --chalk
  textMuted: '#91887A', // --chalk-3
  grid: 'rgba(56, 49, 42, 0.6)', // --hair at 60 %
  up: '#3EE89A', // --gain
  down: '#FF9640', // --loss
  line: '#FF3D7F', // --pink
  areaTop: 'rgba(255, 61, 127, 0.28)',
  areaBottom: 'rgba(255, 61, 127, 0)',
  crosshair: '#CBC2B4', // --chalk-2
  accent: '#FF3D7F', // --pink
  accentText: '#12100E', // --peat
  fontFamily: '"IBM Plex Mono", monospace',
  fontSize: 12,
};
