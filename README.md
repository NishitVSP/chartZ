# chartZ

**A small, fast candlestick chart for live trading apps.** Canvas-drawn, written in TypeScript, with
**zero runtime dependencies** and under 30 KB gzipped.

[![npm](https://img.shields.io/npm/v/@zuttora/charts?color=FF3D7F&label=npm)](https://www.npmjs.com/package/@zuttora/charts)
[![CI](https://github.com/NishitVSP/chartZ/actions/workflows/ci.yml/badge.svg)](https://github.com/NishitVSP/chartZ/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@zuttora/charts?color=3EE89A)](LICENSE)

![chartZ: 5-minute candles with an EMA, Bollinger Bands and an RSI pane](https://raw.githubusercontent.com/NishitVSP/chartZ/main/docs/screenshot.png)

chartZ is the chart behind [Zuttora](https://zuttora.me), a paper-trading platform for options.
It is published on npm as **`@zuttora/charts`**.

## Features

- **Live by design.** Feed it raw prices with `applyTick(price, time)`. The last candle moves, a new
  one opens when its time slot starts, and a countdown shows when the current candle closes.
- **Four chart types:** candles (hollow-up or filled), line, area and Heikin-Ashi.
- **Seven timeframes** out of the box: 1m, 5m, 10m, 1h, 3h, 6h and 1D, aligned to any time zone.
- **Indicators:** SMA, EMA and Bollinger Bands over the price; RSI and MACD in their own panes.
  They update on every tick.
- **Drawing tools:** horizontal line, trend line, ray, zone, Fibonacci retracement, text note and a
  ruler. Drawings are pinned to time and price, so they stay put when the timeframe changes.
- **Trading overlays:** price lines (entry, target, stop loss) and buy/sell markers.
- **Touch and mouse:** drag to pan, wheel or pinch to zoom, hold or hover for a crosshair, drag
  the price axis to rescale, double-tap to reset, plus keyboard shortcuts.
- **Infinite history:** a `needMore` event asks you for older candles as the user scrolls back.
- **Light on the page:** no dependencies, ES modules, tree-shakeable, sharp on high-DPI screens,
  respects `prefers-reduced-motion`.

## Install

```sh
npm install @zuttora/charts
# or
yarn add @zuttora/charts
```

## Quick start

The chart fills its container, so **the container must have a height**.

```html
<div id="chart" style="height: 480px"></div>
```

```ts
import { createChart, zuttoraTheme, INTERVAL_MS } from '@zuttora/charts';

const chart = createChart(document.getElementById('chart')!, {
  intervalMs: INTERVAL_MS['5m'], // candle size
  tzOffsetMs: 0,                 // time zone for slots and labels (UTC here; IST_OFFSET_MS for India)
  priceDecimals: 2,
  theme: zuttoraTheme,
});

// Candles are { t, o, h, l, c }. t is the start of the candle's slot, in epoch milliseconds.
const closed = [
  { t: 1766217600000, o: 100.0, h: 101.2, l: 99.6, c: 100.8 },
  { t: 1766217900000, o: 100.8, h: 101.5, l: 100.1, c: 101.1 },
  // ...oldest first
];
const forming = { t: 1766218200000, o: 101.1, h: 101.3, l: 100.9, c: 101.0 };

chart.setData(closed, forming, /* hasMore */ true);

// Live prices: call this for every trade or quote.
socket.on('price', ({ price, time }) => chart.applyTick(price, time));
```

That is a working live chart. Everything below is optional.

## Guide

### Loading older candles

When the user scrolls near the oldest loaded candle, `needMore` fires once. Fetch the older
candles and hand them over; the view does not jump.

```ts
chart.on('needMore', async (oldest) => {
  const older = await fetchCandles({ before: oldest });
  chart.prependData(older, /* hasMore */ older.length > 0);
});
```

### Going back to live

```ts
chart.on('liveChange', (atLive) => {
  goLiveButton.hidden = atLive;
});
goLiveButton.onclick = () => chart.scrollToLive();
```

### Indicators

Pass the full list each time; the chart compares by `id` and keeps the state of the ones that did not
change.

```ts
chart.setIndicators([
  { id: 'ema20', type: 'ema', period: 20, color: '#C792EA' },
  { id: 'bb',    type: 'bollinger', period: 20, stdDev: 2, color: '#6EA8FF' },
  { id: 'rsi',   type: 'rsi', period: 14, color: '#C792EA' },
  { id: 'macd',  type: 'macd', fast: 12, slow: 26, signal: 9, color: '#6EA8FF', signalColor: '#FFD34D' },
]);

chart.setIndicators([]); // remove all
```

| Type        | Options                                   | Drawn         |
| ----------- | ----------------------------------------- | ------------- |
| `sma`       | `period`, `color`                         | over candles  |
| `ema`       | `period`, `color`                         | over candles  |
| `bollinger` | `period`, `stdDev`, `color`               | over candles  |
| `rsi`       | `period`, `color`                         | own pane      |
| `macd`      | `fast`, `slow`, `signal`, `color`, `signalColor` | own pane |

### Drawing tools

Arm a tool, and the next taps or clicks place its points (or press and drag). Click a finished
drawing to pick it; drag it to move it, drag one of its squares to move a point, press `Delete` to
remove it, `Escape` to cancel.

```ts
chart.setDrawingTool('trend'); // 'hline' | 'trend' | 'ray' | 'rect' | 'fib' | 'note' | 'measure'
chart.setDrawingTool(null);    // disarm

chart.setDrawingColor('#FFD34D'); // colour of the next drawing and of the picked one
chart.deleteSelected();
chart.clearDrawings();
```

The chart does not store drawings; your app does. Save them when they change and restore them later:

```ts
chart.on('drawingsChange', (list) => localStorage.setItem('drawings', JSON.stringify(list)));
chart.setDrawings(JSON.parse(localStorage.getItem('drawings') ?? '[]'));
```

A `note` needs words. When one is made or double-tapped, `drawingEdit` fires:

```ts
chart.on('drawingEdit', (d) => {
  const text = prompt('Note', d.text ?? '');
  if (text !== null) chart.updateDrawing(d.id, { text });
});
```

`measure` is a ruler: it shows the price change, the percentage and the number of candles between two points, and is never saved.

### Price lines and markers

```ts
chart.setPriceLines([
  { id: 'entry',  price: 101.0, label: 'Entry',     color: '#F3EDE2' },
  { id: 'target', price: 104.0, label: 'Target',    color: '#3EE89A', style: 'dotted' },
  { id: 'stop',   price:  99.5, label: 'Stop loss', color: '#FF9640', style: 'dotted' },
]);

chart.setMarkers([
  { id: 'b1', t: 1766217900000, price: 100.9, kind: 'buy', label: 'B', tooltip: 'Bought 65 @ 100.90' },
]);
```

### Changing options later

```ts
chart.setOptions({ type: 'heikinAshi' });
chart.setOptions({ intervalMs: INTERVAL_MS['1h'] }); // then setData with 1h candles
```

### Theming

`theme` is required. Start from `zuttoraTheme` and override what you like:

```ts
createChart(el, {
  /* ... */
  theme: {
    ...zuttoraTheme,
    background: '#FFFFFF',
    text: '#111111',
    up: '#16A34A',
    down: '#DC2626',
    fontFamily: '"JetBrains Mono", monospace',
  },
});
```

Theme keys: `background`, `text`, `textMuted`, `grid`, `up`, `down`, `line`, `areaTop`, `areaBottom`,
`crosshair`, `accent`, `accentText`, `fontFamily`, `fontSize`.

### Using it in React

```tsx
import { useEffect, useRef } from 'react';
import { createChart, zuttoraTheme, INTERVAL_MS, type Chart } from '@zuttora/charts';

export function PriceChart({ candles, forming }) {
  const box = useRef<HTMLDivElement>(null);
  const chart = useRef<Chart | null>(null);

  useEffect(() => {
    chart.current = createChart(box.current!, {
      intervalMs: INTERVAL_MS['5m'], tzOffsetMs: 0, priceDecimals: 2, theme: zuttoraTheme,
    });
    return () => chart.current?.destroy();
  }, []);

  useEffect(() => {
    chart.current?.setData(candles, forming, false);
  }, [candles, forming]);

  return <div ref={box} style={{ height: 480 }} />;
}
```

The chart draws on a canvas, so it must run in the browser (with Next.js, use it in a client component).

## API

### `createChart(container, options): Chart`

| Option          | Type                                  | Default            | Meaning |
| --------------- | ------------------------------------- | ------------------ | ------- |
| `intervalMs`    | `number`                              | required           | Candle size in ms. Use `INTERVAL_MS['1m' \| '5m' \| '10m' \| '1h' \| '3h' \| '6h' \| '1D']`. |
| `tzOffsetMs`    | `number`                              | required           | Offset from UTC for slots and labels. `0` for UTC, `IST_OFFSET_MS` for India. |
| `priceDecimals` | `number`                              | required           | Decimals shown on prices. |
| `theme`         | `ChartTheme`                          | required           | Colours and font. |
| `minMove`       | `number`                              | `10 ** -priceDecimals` | Smallest price step (tick size), e.g. `0.05`. |
| `type`          | `'candles' \| 'line' \| 'area' \| 'heikinAshi'` | `'candles'` | Chart type. |
| `candleStyle`   | `'hollowUp' \| 'filled'`              | `'hollowUp'`       | Up candles hollow or solid. |
| `labels`        | `Partial<ChartLabels>`                | English            | Legend words (`open`, `high`, `low`, `close`, `change`, `noData`, `heikinAshi`). |
| `locale`        | `string`                              | `'en-IN'`          | Number formatting. |
| `reducedMotion` | `boolean`                             | system setting     | Turns off the animations. |
| `ariaLabel`     | `string`                              | `'Price chart'`    | Accessible name. |
| `now`           | `() => number`                        | `Date.now`         | Clock, e.g. server-corrected time. |

### Chart methods

| Method | What it does |
| ------ | ------------ |
| `setData(closed, forming, hasMore)` | Replace all candles. `closed` oldest first; `forming` is the live candle or `null`. |
| `prependData(older, hasMore)` | Add older candles from paging back. Keeps the view still. |
| `replaceClosed(candles)` | Overwrite closed candles with the same `t` (server corrections). |
| `applyTick(price, time)` | A live price. Updates the forming candle or opens the next one. |
| `setOptions(patch)` | Change any option. |
| `setIndicators(specs)` | Show these indicators (diffed by `id`). |
| `setPriceLines(lines)` / `setMarkers(markers)` | Horizontal lines / buy-sell markers. |
| `setDrawingTool(tool \| null)` | Arm or disarm a drawing tool. |
| `setDrawings(list)` / `getDrawings()` | Restore / read drawings. |
| `updateDrawing(id, { text?, color? })` | Change a drawing's words or colour. |
| `setDrawingColor(color)` / `deleteSelected()` / `clearDrawings()` | Drawing edits. |
| `scrollToLive()` / `fitAll()` | Jump to the latest candle / fit everything loaded. |
| `on(event, listener)` | Subscribe. Returns an unsubscribe function. |
| `destroy()` | Remove the chart and all its listeners. |

### Events

| Event | Payload | When |
| ----- | ------- | ---- |
| `needMore` | `oldest: number` | The user scrolled near the oldest candle. |
| `liveChange` | `atLive: boolean` | The view left or came back to the live edge. |
| `candleClosed` | `candle` | The forming candle closed. |
| `crosshair` | `candle \| null` | The candle under the crosshair. |
| `drawingsChange` | `drawings` | A drawing was made, moved, recoloured, edited or deleted. |
| `selectionChange` | `id \| null` | The picked drawing changed. |
| `drawProgress` | `{ tool, placed, needed } \| null` | Progress while placing a drawing (for hints). |
| `drawingEdit` | `drawing` | A note needs its text. |

### Other exports

- `INTERVAL_MS`: candle sizes in ms (`'1m'`, `'5m'`, `'10m'`, `'1h'`, `'3h'`, `'6h'`, `'1D'`).
- `IST_OFFSET_MS`: India's UTC offset (+5:30).
- `bucketStart(time, intervalMs, offsetMs?)`: the slot start for a timestamp. Use it to build candles.
- `heikinAshi(candles)`: Heikin-Ashi candles from regular ones.
- `zuttoraTheme`: the default dark theme.
- Types: `Candle`, `Chart`, `ChartOptions`, `ChartTheme`, `ChartType`, `IndicatorSpec`, `PriceLine`,
  `Marker`, `Drawing`, `DrawingTool`, `ChartEvents` and more.

### Gestures and keys

| Input | Action |
| ----- | ------ |
| Drag | Pan |
| Wheel / pinch | Zoom |
| Hover (mouse) / press and hold (touch) | Crosshair |
| Drag the price axis | Stretch the price scale |
| Double-click / double-tap | Reset the view |
| `←` `→` (with `Shift`: 10 candles) | Pan |
| `+` `-` | Zoom |
| `Home` / `End` | Oldest / latest candle |
| `Delete` or `Backspace` | Delete the picked drawing |
| `Escape` | Cancel a drawing, or hide the crosshair |

## Try the demo

```sh
git clone https://github.com/NishitVSP/chartZ.git
cd chartZ
yarn install
yarn build
python3 -m http.server   # or: npx serve .
```

Open <http://localhost:8000/demo/>. It runs a fake live feed. URL options:
`?type=candles|line|area|heikinAshi`, `&interval=1m|5m|10m|1h|3h|6h|1D`, `&ind=ema20,bb,rsi,macd`,
`&tick=200` (ms between fake ticks).

## Contributing

```sh
yarn typecheck && yarn lint && yarn test && yarn build && yarn size
```

House rules: no runtime dependencies; TypeScript that Node can run by stripping types (no `enum`,
`namespace` or constructor parameter properties); relative imports end in `.ts`; square corners
only; the built bundle stays under 30 KB gzipped (`yarn size` checks it).

See [CHANGELOG.md](CHANGELOG.md) for what changed in each version.

## License

[MIT](LICENSE) © Nishit
