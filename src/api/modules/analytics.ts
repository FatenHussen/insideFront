/** Metrics dashboard and exports (§19, §27). */
import type {
  MetricsInterval, MetricsReport, MetricsSeries, MetricsSeriesPoint, MoneyByCurrency, PeriodMetrics,
} from '@/domain/types';
import type { DownloadedFile } from '../transport';
import { file, get } from '../transport';
import { ApiError } from '../errors';
import { authorize, delay, fail } from '../mock/kit';

export interface MetricsQuery { from?: string; to?: string; interval?: MetricsInterval }

export interface AnalyticsApi {
  /** Period report with previous-period comparison and programme targets. Needs analytics.view. */
  metrics(params?: MetricsQuery): Promise<MetricsReport>;
  /**
   * Daily or weekly buckets for the same period. Needs analytics.view.
   * `null` when the backend has not published GET /metrics/series yet (HTTP 404).
   */
  series(params?: MetricsQuery): Promise<MetricsSeries | null>;
  /** CSV of the same period. Needs analytics.export. */
  exportCsv(params?: MetricsQuery): Promise<DownloadedFile>;
}

export const analyticsHttp: AnalyticsApi = {
  metrics: (params) => get<MetricsReport>('/metrics', { from: params?.from, to: params?.to }),
  series: async (params) => {
    try {
      return await get<MetricsSeries>('/metrics/series', { from: params?.from, to: params?.to, interval: params?.interval });
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return null;
      throw error;
    }
  },
  exportCsv: (params) => file('/metrics/export', { from: params?.from, to: params?.to }, 'inside-metrics.csv'),
};

const DAY = 86_400_000;
const LAUNCH = '2026-10-01T00:00:00.000000Z';

function startOfDay(isoDate: string) {
  return new Date(`${isoDate}T00:00:00.000Z`);
}
function endOfDay(isoDate: string) {
  return new Date(`${isoDate}T23:59:59.999Z`);
}
function isoDate(d: Date) {
  return d.toISOString().slice(0, 10);
}

function resolvePeriod(params: MetricsQuery = {}) {
  const to = params.to ? endOfDay(params.to) : new Date();
  const from = params.from ? startOfDay(params.from) : new Date(to.getTime() - 30 * DAY);
  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) fail(422, 'VALIDATION_ERROR', { from: ['Invalid date.'] });
  if (to.getTime() <= from.getTime()) fail(422, 'VALIDATION_ERROR', { to: ['The end date must be after the start date.'] });
  if ((to.getTime() - from.getTime()) / DAY > 400) fail(422, 'VALIDATION_ERROR', {}, 'The period may not exceed 400 days.');
  if (params.interval && params.interval !== 'day' && params.interval !== 'week') {
    fail(422, 'VALIDATION_ERROR', { interval: ['Interval must be day or week.'] });
  }
  const launch = new Date(LAUNCH);
  const clippedFrom = from < launch ? launch : from;
  return { from: clippedFrom, to, launch };
}

function daysOf(from: Date, to: Date) {
  return Math.max(1, Math.round((to.getTime() - from.getTime()) / DAY));
}

function wave(seed: number) {
  const x = Math.sin(seed * 12.9898) * 43758.5453;
  return x - Math.floor(x);
}

/** Deterministic demo figures for one day; busier in the middle of the week, rising slowly over time. */
function dayMetrics(day: number, pace: number): PeriodMetrics {
  const seed = day / DAY;
  const weekday = new Date(day).getUTCDay();
  const level = pace * (weekday === 5 ? 0.45 : weekday === 6 ? 0.75 : 1.15);
  // Rounds up as often as the fraction says, so rare events still happen on some days.
  const n = (perDay: number, salt: number) => Math.floor(perDay * level * (0.6 + wave(seed + salt) * 0.8) + wave(seed * 1.7 + salt));
  const submitted = n(5.1, 1);
  const inquiries = n(1.7, 3);
  const purposes = {
    subscription_new: n(0.18, 11), subscription_renewal: n(0.12, 12), listing_featuring: n(0.1, 13), promotion: n(0.05, 14),
  };
  const paid = Object.values(purposes).reduce((a, b) => a + b, 0);
  return {
    genuine_requests: Math.min(submitted, n(3.6, 2)),
    requests_submitted: submitted,
    listings_published: n(2.8, 4),
    office_contact_clicks: n(13.5, 5),
    inquiries,
    deals: Math.min(inquiries, n(0.2, 6)),
    commissions_collected: {
      ...(wave(seed) > 0.65 ? { SYP: String(n(90, 7) * 10_000) } : {}),
      ...(wave(seed + 2) > 0.7 ? { USD: (n(18, 8) * 10).toFixed(4) } : {}),
    },
    offices_verified: n(0.25, 9),
    trials_started: n(0.3, 10),
    subscriptions_activated: purposes.subscription_new,
    trial_conversions: Math.min(purposes.subscription_new, n(0.1, 15)),
    average_review_seconds: wave(seed + 4) < 0.08 ? null : Math.round(1400 + wave(seed + 5) * 700),
    average_office_review_seconds: wave(seed + 8) < 0.5 ? null : Math.round(5400 + wave(seed + 9) * 5400),
    average_first_offer_seconds: wave(seed + 6) < 0.1 ? null : Math.round(60_000 + wave(seed + 7) * 30_000),
    service_requests: n(0.65, 16),
    payments_succeeded: paid,
    payments_collected: paid ? { SYP: String(paid * 140_000), USD: (paid * 20).toFixed(2) } : {},
    payments_by_purpose: purposes,
    investment_projects_published: n(0.05, 17),
    investment_opportunities_published: n(0.03, 18),
    investment_interests: n(1.1, 19),
  };
}

const COUNTS = [
  'genuine_requests', 'requests_submitted', 'listings_published', 'office_contact_clicks', 'inquiries', 'deals', 'offices_verified',
  'trials_started', 'subscriptions_activated', 'trial_conversions', 'service_requests', 'payments_succeeded',
  'investment_projects_published', 'investment_opportunities_published', 'investment_interests',
] as const;

/** Adds up the days in [from, to), so the report and the series always agree, as the contract requires. */
function demoMetrics(from: Date, to: Date, pace = 1): PeriodMetrics {
  const days: PeriodMetrics[] = [];
  for (let t = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()); t < to.getTime(); t += DAY) days.push(dayMetrics(t, pace));
  const average = (key: 'average_review_seconds' | 'average_office_review_seconds' | 'average_first_offer_seconds') => {
    const known = days.map((d) => d[key]).filter((v): v is number => typeof v === 'number');
    return known.length ? Math.round(known.reduce((a, b) => a + b, 0) / known.length) : null;
  };
  const merge = (records: (Record<string, string | number> | undefined)[]) => {
    const out: Record<string, number> = {};
    for (const record of records) for (const [key, value] of Object.entries(record ?? {})) out[key] = (out[key] ?? 0) + Number(value);
    return out;
  };
  const money = (records: (MoneyByCurrency | undefined)[]): MoneyByCurrency =>
    Object.fromEntries(Object.entries(merge(records)).map(([code, value]) => [code, value.toFixed(2)]));
  return {
    ...(Object.fromEntries(COUNTS.map((key) => [key, days.reduce((sum, d) => sum + (d[key] ?? 0), 0)])) as Record<(typeof COUNTS)[number], number>),
    commissions_collected: money(days.map((d) => d.commissions_collected)),
    payments_collected: money(days.map((d) => d.payments_collected)),
    payments_by_purpose: merge(days.map((d) => d.payments_by_purpose)),
    average_review_seconds: average('average_review_seconds'),
    average_office_review_seconds: average('average_office_review_seconds'),
    average_first_offer_seconds: average('average_first_offer_seconds'),
  };
}

function reportFor(params: MetricsQuery = {}): MetricsReport {
  const { from, to, launch } = resolvePeriod(params);
  const length = Math.max(1, to.getTime() - from.getTime());
  let prevFrom = new Date(from.getTime() - length);
  if (prevFrom < launch) prevFrom = launch;
  const hasPrevious = prevFrom < from;
  const metrics = demoMetrics(from, to, 1);
  const previous = hasPrevious ? demoMetrics(prevFrom, from, 0.86) : null;
  return {
    period: { from: from.toISOString(), to: to.toISOString() },
    previous_period: hasPrevious ? { from: prevFrom.toISOString(), to: from.toISOString() } : null,
    launch_at: LAUNCH,
    targets: {
      genuine_requests: { target: 1000, achieved: 312 },
      subscribed_offices: { target: 50, achieved: 9 },
    },
    metrics,
    previous_metrics: previous,
  };
}

function intervalOf(params: MetricsQuery, from: Date, to: Date): MetricsInterval {
  if (params.interval) return params.interval;
  return daysOf(from, to) <= 45 ? 'day' : 'week';
}

function pointsFor(from: Date, to: Date, interval: MetricsInterval, pace: number): MetricsSeriesPoint[] {
  const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  if (interval === 'week') first.setUTCDate(first.getUTCDate() - ((first.getUTCDay() + 6) % 7));
  const step = interval === 'week' ? 7 * DAY : DAY;
  const points: MetricsSeriesPoint[] = [];
  for (let t = first.getTime(); t < to.getTime(); t += step) {
    const start = new Date(Math.max(t, from.getTime()));
    const end = new Date(Math.min(t + step, to.getTime()));
    points.push({ start: start.toISOString(), end: new Date(end.getTime() - 1).toISOString(), metrics: demoMetrics(start, end, pace) });
  }
  return points;
}

function seriesFor(params: MetricsQuery = {}): MetricsSeries {
  const report = reportFor(params);
  const from = new Date(report.period.from);
  const to = new Date(report.period.to);
  const interval = intervalOf(params, from, to);
  const previous = report.previous_period
    ? pointsFor(new Date(report.previous_period.from), new Date(report.previous_period.to), interval, 0.86)
    : null;
  return {
    period: report.period,
    previous_period: report.previous_period,
    launch_at: report.launch_at,
    interval,
    points: pointsFor(from, to, interval, 1),
    previous_points: previous,
  };
}

function csvCell(value: unknown) {
  if (value === null || value === undefined) return '';
  if (typeof value === 'object') return JSON.stringify(value);
  return String(value);
}

export const analyticsMock: AnalyticsApi = {
  async metrics(params) {
    authorize('analytics.view');
    await delay();
    return reportFor(params);
  },
  async series(params) {
    authorize('analytics.view');
    await delay();
    return seriesFor(params);
  },
  async exportCsv(params) {
    authorize('analytics.export');
    await delay();
    const report = reportFor(params);
    const rows = [['metric', 'current', 'previous']];
    for (const [metric, value] of Object.entries(report.metrics)) {
      rows.push([metric, csvCell(value), csvCell(report.previous_metrics?.[metric as keyof PeriodMetrics] ?? null)]);
    }
    const body = rows.map((r) => r.map((c) => `"${c.replace(/"/g, '""')}"`).join(',')).join('\n');
    const from = isoDate(new Date(report.period.from));
    const to = isoDate(new Date(report.period.to));
    return {
      blob: new Blob([body], { type: 'text/csv;charset=UTF-8' }),
      filename: `inside-metrics-${from}-${to}.csv`,
      truncated: false,
    };
  },
};
