# Changelog

## 0.3.1
- Docs only: a new README (install, quick start, guide, full API tables, React example, screenshot) and npm metadata (repository, homepage, keywords). No code changes.

## 0.3.0
- Drawing tools: horizontal line, trend line, ray, zone (rectangle), Fibonacci retracement, note and a ruler (`setDrawingTool`). Tap or click to place points, or press and drag; pick a drawing to move it, drag a point of it, recolour it or delete it. Drawings are held by time and price, so they stay put when the candle size changes. The host saves them (`drawingsChange`, `setDrawings`) and answers `drawingEdit` for a note's words.

## 0.2.0
- Indicators: `setIndicators` with SMA, EMA, Bollinger Bands (over the candles), RSI and MACD (own panes). Calculated from every loaded close including the forming candle, one step per live tick; the legend shows each value and the crosshair reads a pane's own value.

## 0.1.0
- Core: IST time slots, candle series with the live-tick rules, viewport, price scale, time labels, Heikin-Ashi, Zuttora theme.
- Rendering: candles (hollow-up or filled), line, area, Heikin-Ashi; grid, axes, last price with countdown, close and range tweens, tick pulse, price lines, buy/sell markers, crosshair and DOM legend. Square corners only.
- Interaction: drag to pan, wheel and pinch to zoom, press-and-hold crosshair on touch, price-axis scaling, double-click or double-tap resets, arrow keys, `needMore` and `liveChange` events.
- Not in 0.1.0: indicators (0.2.0).
