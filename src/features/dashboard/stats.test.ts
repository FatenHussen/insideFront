import { describe, expect, it } from 'vitest';
import { change, daysToTarget, elapsedDays, isCompleteBucket, isNotable, periodScale, summarize } from './stats';

const span = (from: string, to: string) => ({ from: `${from}T00:00:00Z`, to: `${to}T00:00:00Z` });
const now = Date.parse('2026-12-30T00:00:00Z');

describe('period comparison', () => {
  it('counts only elapsed days', () => {
    expect(elapsedDays(span('2026-12-20', '2026-12-25'), now)).toBe(5);
    expect(elapsedDays(span('2026-12-25', '2027-01-10'), now)).toBe(5);
  });

  it('scales a previous period cut short by the launch date', () => {
    const scale = periodScale(span('2026-11-30', '2026-12-30'), span('2026-11-20', '2026-11-30'), now);
    expect(scale).toBe(3);
    expect(change(30, 10, scale)).toBe(0);
    expect(isNotable(30, 10, scale)).toBe(false);
  });

  it('leaves near-equal periods alone', () => {
    expect(periodScale(span('2026-11-30', '2026-12-30'), span('2026-10-30', '2026-11-30'), now)).toBe(1);
    expect(periodScale(span('2026-11-30', '2026-12-30'), null, now)).toBe(1);
  });

  it('handles zero and missing baselines', () => {
    expect(change(3, 0)).toBe(Infinity);
    expect(change(0, 0)).toBe(0);
    expect(change(3, null)).toBeNull();
  });

  it('separates real movement from small-number noise', () => {
    expect(isNotable(2, 1)).toBe(false);
    expect(isNotable(5, 0)).toBe(false);
    expect(isNotable(120, 118)).toBe(false);
    expect(isNotable(160, 100)).toBe(true);
    expect(isNotable(60, 100)).toBe(true);
    expect(isNotable(0, 0)).toBe(false);
  });
});

describe('series summary', () => {
  it('describes the buckets', () => {
    expect(summarize([2, 4, 6, 8])).toMatchObject({ total: 20, average: 5, median: 5, peak: 8, peakIndex: 3 });
    expect(summarize([2, 4, 6, 8])!.deviation).toBeCloseTo(2.582, 3);
  });

  it('keeps partial buckets out of the average but in the total', () => {
    expect(summarize([4, 4, 4, 0], [true, true, true, false])).toMatchObject({ total: 12, average: 4, deviation: 0 });
  });

  it('skips buckets without data', () => {
    expect(summarize([null, 3, null])).toMatchObject({ total: 3, peakIndex: 1, deviation: null });
    expect(summarize([null, null])).toBeNull();
  });

  it('recognises complete buckets', () => {
    expect(isCompleteBucket({ start: '2026-12-28T00:00:00Z', end: '2026-12-28T23:59:59.999Z' }, 'day', now)).toBe(true);
    expect(isCompleteBucket({ start: '2026-12-30T00:00:00Z', end: '2026-12-30T23:59:59.999Z' }, 'day', now)).toBe(false);
    expect(isCompleteBucket({ start: '2026-12-03T00:00:00Z', end: '2026-12-06T23:59:59.999Z' }, 'week', now)).toBe(false);
  });
});

it('projects the days left to a target', () => {
  expect(daysToTarget(312, 1000, 4)).toBe(172);
  expect(daysToTarget(1000, 1000, 0)).toBe(0);
  expect(daysToTarget(3, 10, 0)).toBeNull();
});
