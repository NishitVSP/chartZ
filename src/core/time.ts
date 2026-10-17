/** India Standard Time is UTC+05:30 all year (no daylight saving). */
export const IST_OFFSET_MS = 19_800_000;

export const INTERVAL_MS = {
  '1m': 60_000,
  '5m': 300_000,
  '10m': 600_000,
  '1h': 3_600_000,
  '3h': 10_800_000,
  '6h': 21_600_000,
  '1D': 86_400_000,
} as const;
export type IntervalId = keyof typeof INTERVAL_MS;

/** The start (epoch ms) of the slot of length `intervalMs` that contains `timeMs`, aligned to IST midnight. */
export function bucketStart(timeMs: number, intervalMs: number, offsetMs: number = IST_OFFSET_MS): number {
  return Math.floor((timeMs + offsetMs) / intervalMs) * intervalMs - offsetMs;
}

/** The first millisecond after the slot that starts at `slotStart`. */
export function slotEnd(slotStart: number, intervalMs: number): number {
  return slotStart + intervalMs;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;

export interface ClockParts {
  year: number;
  month: number; // 0-11
  day: number;
  hour: number;
  minute: number;
}

/** Calendar fields of `timeMs` in the fixed offset zone. Reads UTC fields only, never local getters. */
export function clockParts(timeMs: number, offsetMs: number = IST_OFFSET_MS): ClockParts {
  const d = new Date(timeMs + offsetMs);
  return {
    year: d.getUTCFullYear(),
    month: d.getUTCMonth(),
    day: d.getUTCDate(),
    hour: d.getUTCHours(),
    minute: d.getUTCMinutes(),
  };
}

const two = (n: number): string => (n < 10 ? `0${n}` : String(n));

export function monthName(month: number): string {
  return MONTHS[month] ?? '';
}

/** `17 Oct` */
export function formatDate(timeMs: number, offsetMs: number = IST_OFFSET_MS): string {
  const p = clockParts(timeMs, offsetMs);
  return `${p.day} ${monthName(p.month)}`;
}

/** `14:35` */
export function formatClock(timeMs: number, offsetMs: number = IST_OFFSET_MS): string {
  const p = clockParts(timeMs, offsetMs);
  return `${two(p.hour)}:${two(p.minute)}`;
}

/** The crosshair's time tag: `17 Oct 14:35` for intraday slots, `17 Oct 2026` for one-day slots. */
export function formatSlotTime(slotStart: number, intervalMs: number, offsetMs: number = IST_OFFSET_MS): string {
  const p = clockParts(slotStart, offsetMs);
  const date = `${p.day} ${monthName(p.month)}`;
  return intervalMs >= INTERVAL_MS['1D'] ? `${date} ${p.year}` : `${date} ${two(p.hour)}:${two(p.minute)}`;
}
