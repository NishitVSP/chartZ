const formatters = new Map<string, Intl.NumberFormat>();

/** A cached fixed-decimals number formatter (`en-IN` by default). */
export function priceFormatter(decimals: number, locale = 'en-IN'): (value: number) => string {
  const key = `${locale}|${decimals}`;
  let f = formatters.get(key);
  if (!f) {
    f = new Intl.NumberFormat(locale, { minimumFractionDigits: decimals, maximumFractionDigits: decimals });
    formatters.set(key, f);
  }
  const fmt = f;
  return (value: number) => fmt.format(value);
}

/** Time left in a slot: `0:42`, or `2:14:05` once an hour or more is left. */
export function formatCountdown(msLeft: number): string {
  const total = Math.max(0, Math.ceil(msLeft / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = s < 10 ? `0${s}` : String(s);
  if (h > 0) return `${h}:${m < 10 ? '0' : ''}${m}:${ss}`;
  return `${m}:${ss}`;
}

export interface ChangeParts {
  direction: 1 | -1 | 0;
  arrow: '▲' | '▼' | '';
  /** `+0.80`, `−0.80` or `0.00` (a real minus sign). */
  amount: string;
  /** `+0.35%`, `−0.35%` or `0.00%`. */
  percent: string;
}

/** The change of one candle: `c − o`, with its sign, arrow and percentage of `o`. */
export function changeParts(o: number, c: number, decimals: number, locale = 'en-IN'): ChangeParts {
  const fmt = priceFormatter(decimals, locale);
  const pctFmt = priceFormatter(2, locale);
  const diff = c - o;
  const direction = diff > 0 ? 1 : diff < 0 ? -1 : 0;
  const pct = o !== 0 ? (diff / o) * 100 : 0;
  const sign = direction > 0 ? '+' : direction < 0 ? '−' : '';
  return {
    direction,
    arrow: direction > 0 ? '▲' : direction < 0 ? '▼' : '',
    amount: `${sign}${fmt(Math.abs(diff))}`,
    percent: `${sign}${pctFmt(Math.abs(pct))}%`,
  };
}
