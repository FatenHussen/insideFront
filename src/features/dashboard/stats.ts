/** Figures the overview derives from period totals and series buckets. Pure, so they can be tested. */

const DAY = 86_400_000;

interface Span { from: string; to: string }

/** Days of a period that have actually elapsed; `to` is the end of today while the period is still running. */
export function elapsedDays({ from, to }: Span, now = Date.now()) {
  return Math.max(0, Math.min(Date.parse(to), now) - Date.parse(from)) / DAY;
}

/**
 * What the previous period's totals are multiplied by before comparing. It differs from 1 when the
 * launch date shortened that period or the current one is still running. Gaps under 5% are ignored.
 */
export function periodScale(period: Span, previous: Span | null, now = Date.now()) {
  if (!previous) return 1;
  const current = elapsedDays(period, now);
  const before = elapsedDays(previous, now);
  if (current <= 0 || before <= 0) return 1;
  const scale = current / before;
  return Math.abs(scale - 1) < 0.05 ? 1 : scale;
}

/** Relative change; Infinity when something appeared from zero, null when there is nothing to compare. */
export function change(current: number, previous: number | null | undefined, scale = 1) {
  if (previous === null || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : Number.POSITIVE_INFINITY;
  return current / (previous * scale) - 1;
}

const Z95 = 1.96;

/**
 * Is the change in an event count larger than chance usually produces (95%)? Given the sum of the two
 * counts, the current one is binomial with share scale/(1+scale) if the underlying rate did not move.
 * Normal approximation with continuity correction, which stays cautious on small counts.
 */
export function isNotable(current: number, previous: number, scale = 1) {
  const n = current + previous;
  if (n === 0) return false;
  const share = scale / (1 + scale);
  return (Math.abs(current - n * share) - 0.5) / Math.sqrt(n * share * (1 - share)) > Z95;
}

const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

function median(values: number[]) {
  const s = [...values].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

export interface SeriesSummary {
  total: number;
  average: number;
  median: number;
  /** Sample standard deviation; null with fewer than two buckets. */
  deviation: number | null;
  peak: number;
  peakIndex: number;
}

/**
 * Describes a series. Total and peak use every bucket. Average, median and deviation skip the partial ones
 * (today, or a week cut by the period's edge), unless fewer than three complete buckets remain.
 */
export function summarize(values: (number | null)[], complete: boolean[] = []): SeriesSummary | null {
  const known = values.flatMap((value, index) => (value === null ? [] : [{ value, index }]));
  if (!known.length) return null;
  const whole = known.filter((k) => complete[k.index] !== false);
  const basis = (whole.length >= 3 ? whole : known).map((k) => k.value);
  const m = mean(basis);
  const top = known.reduce((a, b) => (b.value > a.value ? b : a));
  return {
    total: known.reduce((sum, k) => sum + k.value, 0),
    average: m,
    median: median(basis),
    deviation: basis.length > 1 ? Math.sqrt(basis.reduce((sum, v) => sum + (v - m) ** 2, 0) / (basis.length - 1)) : null,
    peak: top.value,
    peakIndex: top.index,
  };
}

/** Whether a bucket covers its whole day or week and has already ended. */
export function isCompleteBucket(point: { start: string; end: string }, interval: 'day' | 'week', now = Date.now()) {
  const end = Date.parse(point.end);
  return end <= now && end - Date.parse(point.start) >= (interval === 'week' ? 7 : 1) * DAY - 1000;
}

/** Days until `target` at a steady daily pace; null when the pace is zero. */
export function daysToTarget(achieved: number, target: number, perDay: number) {
  if (achieved >= target) return 0;
  return perDay > 0 ? Math.ceil((target - achieved) / perDay) : null;
}
