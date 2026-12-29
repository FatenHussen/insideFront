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

/** Deterministic demo figures that grow with the length of the window. */
function demoMetrics(from: Date, to: Date, pace = 1): PeriodMetrics {
  const d = daysOf(from, to);
  const n = (perDay: number, extra = 0) => Math.max(0, Math.round(d * perDay * pace + extra));
  const commissions: MoneyByCurrency = {};
  if (d >= 7) commissions.USD = (n(18, 40) * 10).toFixed(4);
  if (d >= 14) commissions.SYP = String(n(90_000, 120_000));
  const payments: MoneyByCurrency = { SYP: String(n(140_000, 80_000)), USD: (n(22, 10) * 10).toFixed(2) };
  return {
    genuine_requests: n(3.6, 4),
    requests_submitted: n(5.1, 6),
    listings_published: n(2.8, 3),
    office_contact_clicks: n(13.5, 8),
    inquiries: n(1.7, 2),
    deals: n(0.12, 1),
    commissions_collected: commissions,
    offices_verified: n(0.18, 1),
    trials_started: n(0.16, 1),
    subscriptions_activated: n(0.07, 0),
    trial_conversions: n(0.04, 0),
    average_review_seconds: d === 0 ? null : Math.round(1680 + (pace - 1) * 240),
    average_first_offer_seconds: d < 3 ? null : Math.round(72_000 + (1 - pace) * 8_000),
    service_requests: n(0.65, 1),
    payments_succeeded: n(0.45, 2),
    payments_collected: payments,
    payments_by_purpose: {
      subscription_new: n(0.18, 1),
      subscription_renewal: n(0.12, 1),
      listing_featuring: n(0.1, 0),
      promotion: n(0.05, 0),
    },
    investment_projects_published: n(0.04, 0),
    investment_opportunities_published: n(0.03, 0),
    investment_interests: n(1.1, 2),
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

function bucketStarts(from: Date, to: Date, interval: MetricsInterval) {
  const starts: Date[] = [];
  if (interval === 'day') {
    for (let t = Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()); t <= to.getTime(); t += DAY) {
      starts.push(new Date(t));
    }
    return starts;
  }
  const first = new Date(Date.UTC(from.getUTCFullYear(), from.getUTCMonth(), from.getUTCDate()));
  const weekday = (first.getUTCDay() + 6) % 7;
  first.setUTCDate(first.getUTCDate() - weekday);
  for (let t = first.getTime(); t <= to.getTime(); t += 7 * DAY) starts.push(new Date(Math.max(t, from.getTime())));
  return starts;
}

function pointMetrics(start: Date, pace: number): PeriodMetrics {
  const seed = start.getTime() / DAY;
  const n = (base: number) => Math.max(0, Math.round(base * pace * (0.55 + wave(seed + base) * 0.9)));
  const submitted = n(5.1);
  const genuine = Math.min(submitted, n(3.6));
  const inquiries = n(1.7);
  return {
    genuine_requests: genuine,
    requests_submitted: submitted,
    listings_published: n(2.8),
    office_contact_clicks: n(13.5),
    inquiries,
    deals: Math.min(inquiries, n(0.18)),
    commissions_collected: {
      ...(wave(seed) > 0.35 ? { SYP: String(n(90_000) * 1000) } : {}),
      ...(wave(seed + 2) > 0.55 ? { USD: (n(18) * 10).toFixed(4) } : {}),
    },
    offices_verified: n(0.2),
    trials_started: n(0.18),
    subscriptions_activated: n(0.08),
    trial_conversions: n(0.05),
    average_review_seconds: wave(seed + 4) < 0.08 ? null : Math.round(1400 + wave(seed + 5) * 700),
    average_first_offer_seconds: wave(seed + 6) < 0.1 ? null : Math.round(60_000 + wave(seed + 7) * 30_000),
    service_requests: n(0.65),
    payments_succeeded: n(0.45),
    payments_collected: { SYP: String(n(140_000) * 1000), USD: (n(20) * 10).toFixed(2) },
    payments_by_purpose: {
      subscription_new: n(0.18),
      subscription_renewal: n(0.12),
      listing_featuring: n(0.1),
      promotion: n(0.05),
    },
    investment_projects_published: n(0.05),
    investment_opportunities_published: n(0.03),
    investment_interests: n(1.1),
  };
}

function pointsFor(from: Date, to: Date, interval: MetricsInterval, pace: number): MetricsSeriesPoint[] {
  return bucketStarts(from, to, interval).map((start) => {
    const endMs = interval === 'day' ? start.getTime() + DAY - 1 : Math.min(to.getTime(), start.getTime() + 7 * DAY - 1);
    const clippedStart = start < from ? from : start;
    return {
      start: clippedStart.toISOString(),
      end: new Date(Math.min(endMs, to.getTime())).toISOString(),
      metrics: pointMetrics(clippedStart, pace),
    };
  });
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
