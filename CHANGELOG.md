# Changelog

## 0.2.0
- Indicators: `setIndicators` with SMA, EMA, Bollinger Bands (over the candles), RSI and MACD (own panes). Calculated from every loaded close including the forming candle, one step per live tick; the legend shows each value and the crosshair reads a pane's own value.

## 0.1.0
- Core: IST time slots, candle series with the live-tick rules, viewport, price scale, time labels, Heikin-Ashi, Zuttora theme.
- Rendering: candles (hollow-up or filled), line, area, Heikin-Ashi; grid, axes, last price with countdown, close and range tweens, tick pulse, price lines, buy/sell markers, crosshair and DOM legend. Square corners only.
- Interaction: drag to pan, wheel and pinch to zoom, press-and-hold crosshair on touch, price-axis scaling, double-click or double-tap resets, arrow keys, `needMore` and `liveChange` events.
- Not in 0.1.0: indicators (0.2.0).
