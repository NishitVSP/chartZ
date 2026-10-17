# chartZ (`@zuttora/charts`)

Zuttora's own charting package: candlesticks on an HTML canvas, square corners, no runtime
dependencies. The full design is in Zuttora's `docs/charting.md` (section 6).

## Status

| Milestone | State |
|---|---|
| M3 core (time slots, candle series, viewport, price scale, time labels, Heikin-Ashi, theme) | in this repo |
| M4 rendering, M5 interaction | next |
| `0.1.0` on npm | after M5 |

## Develop

```
yarn install
yarn typecheck && yarn lint && yarn test && yarn build && yarn size
```

Rules: no runtime dependencies, TypeScript that Node can run by stripping types (no `enum`,
`namespace` or constructor parameter properties), relative imports with the `.ts` extension, no
rounded corners, no `console` outside `src/core/warn.ts`.
