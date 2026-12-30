import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  BarChart3, Building2, ClipboardCheck, Handshake, Home, Inbox, Shield, Sparkles, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { api } from '@/api';
import type { MetricsReport, MetricsSeries, MoneyByCurrency, OverviewMetric, OverviewMetrics, PeriodMetrics, ReviewQueue } from '@/domain/types';
import { ChartEmpty, Meter, MovementChart, SERIES, ShareBar, Sparkline, TrendChart } from '@/features/dashboard/kpiCharts';
import { change, daysToTarget, elapsedDays, isCompleteBucket, isNotable, periodScale, summarize } from '@/features/dashboard/stats';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useNavCounters } from '@/features/notifications/useNavCounters';
import { PageHeader } from '@/components/ui/PageHeader';
import { GUTTER, SectionHeader } from '@/components/ui/Section';
import { Empty, ErrorState, Skeleton } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { ExportButton } from '@/components/ui/ExportButton';
import { CountUp } from '@/components/ui/CountUp';
import { Segmented } from '@/components/ui/Tabs';
import { inputClass } from '@/components/ui/Dialog';
import { fmtAmount, fmtDate, fmtDelta, fmtNumber, fmtPercent, fmtSigned } from '@/lib/format';
import i18n from '@/i18n';
import { cn } from '@/lib/cn';

type Preset = 'd7' | 'd30' | 'd90' | 'month' | 'custom';
type CountKey =
  | 'genuine_requests' | 'requests_submitted' | 'listings_published' | 'office_contact_clicks'
  | 'inquiries' | 'deals' | 'offices_verified' | 'trials_started' | 'subscriptions_activated'
  | 'trial_conversions' | 'service_requests';

const DAY = 86_400_000;
/** Large figures on this page. */
const FIGURE = 'font-display font-semibold leading-none text-ink-950';

/** One row of the board: panels joined by hairlines, edge to edge. */
function Board({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-px border-b border-line bg-line [&>*]:min-w-0 [&>*]:bg-surface', className)}>{children}</div>;
}

function Panel({ title, description, icon, aside, children }: {
  title: ReactNode; description?: ReactNode; icon?: ReactNode; aside?: ReactNode; children: ReactNode;
}) {
  return (
    <section>
      <SectionHeader title={title} description={description} icon={icon} aside={aside} />
      <div className={cn('pb-6 pt-2', GUTTER)}>{children}</div>
    </section>
  );
}

/** Period bounds arrive as UTC day edges; format them in UTC so the calendar day does not roll forward. */
const fmtPeriodDate = (iso: string) =>
  new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn', { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(iso));

const isoDate = (d: Date) => {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
};

function rangeFor(preset: Preset, customFrom: string, customTo: string) {
  const today = new Date();
  const to = isoDate(today);
  if (preset === 'custom') return { from: customFrom, to: customTo };
  if (preset === 'month') {
    const from = isoDate(new Date(today.getFullYear(), today.getMonth(), 1));
    // The API requires `to` after `from`; on the 1st the window is yesterday through today.
    return from === to ? { from: isoDate(new Date(today.getTime() - DAY)), to } : { from, to };
  }
  const days = preset === 'd7' ? 7 : preset === 'd90' ? 90 : 30;
  return { from: isoDate(new Date(today.getTime() - days * DAY)), to };
}

function rangeIssue(from: string, to: string): 'invalid' | 'tooLong' | null {
  if (!from || !to) return 'invalid';
  const a = Date.parse(`${from}T00:00:00`);
  const b = Date.parse(`${to}T00:00:00`);
  if (!Number.isFinite(a) || !Number.isFinite(b) || b <= a) return 'invalid';
  if ((b - a) / DAY > 400) return 'tooLong';
  return null;
}

/**
 * FR-ADM-10 overview. Live counters come from GET /dashboard/overview (keys appear only
 * with permission). Period statistics, comparison and targets come from GET /metrics
 * when the staff member holds analytics.view.
 */
export function KpiPage() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canView = can(permissions, 'analytics.view');
  const canExport = can(permissions, 'analytics.export');
  const canReview = can(permissions, 'listings.review');

  const [preset, setPreset] = useState<Preset>('d30');
  const [customFrom, setCustomFrom] = useState(() => rangeFor('d30', '', '').from);
  const [customTo, setCustomTo] = useState(() => rangeFor('d30', '', '').to);
  const range = rangeFor(preset, customFrom, customTo);
  const issue = preset === 'custom' ? rangeIssue(range.from, range.to) : null;

  const overview = useQuery({ queryKey: ['dashboard', 'overview'], queryFn: api.dashboard.overview, refetchInterval: 60_000 });
  const metrics = useQuery({
    queryKey: ['analytics', 'metrics', range.from, range.to],
    queryFn: () => api.analytics.metrics({ from: range.from, to: range.to }),
    enabled: canView && issue === null,
    placeholderData: keepPreviousData,
  });
  const series = useQuery({
    queryKey: ['analytics', 'series', range.from, range.to],
    queryFn: () => api.analytics.series({ from: range.from, to: range.to }),
    enabled: canView && issue === null,
    placeholderData: keepPreviousData,
  });
  const review = useQuery({
    queryKey: ['review', 'counts'],
    queryFn: api.review.summary,
    enabled: canReview,
    refetchInterval: 30_000,
  });

  return (
    <>
      <PageHeader
        icon={BarChart3}
        title={t('kpis.title')}
        subtitle={canView ? t('analytics.subtitle') : t('kpis.subtitle')}
        meta={overview.dataUpdatedAt ? <Badge tone="green" dot>{t('analytics.live')}</Badge> : undefined}
        actions={canExport && issue === null ? (
          <ExportButton run={() => api.analytics.exportCsv({ from: range.from, to: range.to })} />
        ) : undefined}
      />

      {canView && (
        <PeriodBar
          preset={preset}
          onPreset={(next) => {
            if (next === 'custom') {
              const current = rangeFor(preset, customFrom, customTo);
              setCustomFrom(current.from);
              setCustomTo(current.to);
            }
            setPreset(next);
          }}
          from={customFrom}
          to={customTo}
          onFrom={setCustomFrom}
          onTo={setCustomTo}
          issue={issue}
          report={metrics.data}
        />
      )}

      {canView && (
        issue ? null
          : metrics.isPending ? <MetricsSkeleton />
          : metrics.isError ? <ErrorState error={metrics.error} onRetry={() => metrics.refetch()} />
          : metrics.data ? (
            <PeriodReport
              report={metrics.data}
              series={series.data ?? null}
              seriesPending={series.isPending}
              seriesError={series.isError ? series.error : null}
              onRetrySeries={() => series.refetch()}
              stale={metrics.isPlaceholderData || series.isPlaceholderData}
            />
          ) : null
      )}

      <WorkQueue review={canReview ? review.data : undefined} />

      {overview.isPending ? <SnapshotSkeleton />
        : overview.isError ? <ErrorState error={overview.error} onRetry={() => overview.refetch()} />
        : <Snapshot metrics={overview.data} showHeading={canView} />}
    </>
  );
}

function WorkQueue({ review }: { review?: Partial<Record<ReviewQueue, number>> }) {
  const { t } = useTranslation();
  const counters = useNavCounters();
  const items = [
    { key: 'review', path: '/review', count: counters.review, icon: ClipboardCheck },
    { key: 'listings', path: '/listings', count: counters.listings, icon: Home },
    { key: 'requests', path: '/requests/inbox', count: counters.requests, icon: Inbox },
    { key: 'inquiries', path: '/inquiries', count: counters.inquiries, icon: Handshake },
    { key: 'services', path: '/services', count: counters.services, icon: Sparkles },
    { key: 'investment', path: '/investment', count: counters.investment, icon: TrendingUp },
  ].filter((item) => item.count !== undefined);

  if (!items.length) return null;
  const mix = (['new', 'edited', 'duplicate', 'reported', 'offices'] as const)
    .filter((key) => review?.[key] !== undefined)
    .map((key) => ({ name: t(`review.queues.${key}`), value: review?.[key] ?? 0 }));

  return (
    <Board className={cn(mix.length > 0 && 'xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]')}>
      <section className="flex flex-col">
        <SectionHeader title={t('analytics.workQueue')} description={t('analytics.workQueueHint')} />
        <div className="grid flex-1 grid-cols-2 gap-px border-t border-line bg-line md:grid-cols-3 [&>*]:bg-surface">
          {items.map((item) => (
            <Link key={item.key} to={item.path} className={cn('group flex min-w-0 flex-col justify-between gap-5 py-5 transition-colors hover:bg-paper focus-visible:-outline-offset-2', GUTTER)}>
              <span className="flex min-w-0 items-center gap-2 text-[13px] text-ink-700 group-hover:text-ink-950">
                <item.icon className="size-4 shrink-0 text-ink-400 transition-colors group-hover:text-brand-600" aria-hidden />
                <span className="truncate">{t(`nav.${item.key}`)}</span>
              </span>
              <span className={cn(FIGURE, 'text-[34px]', !item.count && 'text-ink-400')}><CountUp value={item.count ?? 0} /></span>
            </Link>
          ))}
        </div>
      </section>
      {mix.length > 0 && (
        <Panel title={t('analytics.reviewMix')} description={t('analytics.reviewMixHint')}>
          <ShareBar data={mix} empty={t('analytics.emptyChart')} />
        </Panel>
      )}
    </Board>
  );
}

const fmtBucket = (iso: string) =>
  new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

const TREND_GROUPS = ['demand', 'conversion', 'money', 'speed', 'payments', 'investment'] as const;
type TrendGroup = (typeof TREND_GROUPS)[number];
type AverageKey = 'average_review_seconds' | 'average_office_review_seconds' | 'average_first_offer_seconds';

const HEADLINE = ['genuine_requests', 'listings_published', 'office_contact_clicks', 'inquiries', 'deals', 'offices_verified'] as const satisfies readonly CountKey[];
const AVERAGES: readonly AverageKey[] = ['average_review_seconds', 'average_office_review_seconds', 'average_first_offer_seconds'];

interface TrendField {
  key: string;
  name: string;
  color: string;
  read: (m: PeriodMetrics) => number | null;
}

const oneDecimal = (n: number) => fmtNumber(Math.round(n * 10) / 10);

function TrendBlock({ series }: { series: MetricsSeries }) {
  const { t } = useTranslation();
  const [group, setGroup] = useState<TrendGroup>('demand');
  const [focus, setFocus] = useState<string | null>(null);

  const sample = series.points[0]?.metrics;
  const currencies = (key: 'commissions_collected' | 'payments_collected') =>
    [...new Set(series.points.flatMap((p) => Object.keys(p.metrics[key] ?? {})))].sort();
  const count = (keys: readonly (keyof PeriodMetrics)[]): TrendField[] => keys.map((key, i) => ({
    key, name: t(`analytics.metrics.${key}`), color: SERIES[i]!, read: (m) => (m[key] as number | undefined) ?? 0,
  }));
  const money = (key: 'commissions_collected' | 'payments_collected'): TrendField[] => currencies(key).map((code) => ({
    key: `${key}_${code}`, name: `${t(`analytics.metrics.${key}`)} · ${code}`, color: SERIES[0], read: (m) => Number(m[key]?.[code] ?? 0),
  }));

  const groups = TREND_GROUPS.filter((g) =>
    (g !== 'payments' || sample?.payments_succeeded !== undefined) && (g !== 'investment' || sample?.investment_interests !== undefined));
  const active = groups.includes(group) ? group : 'demand';
  const fields: TrendField[] = {
    demand: () => count(['requests_submitted', 'genuine_requests', 'listings_published', 'inquiries']),
    conversion: () => count(['deals', 'offices_verified', 'subscriptions_activated', 'trial_conversions']),
    money: () => money('commissions_collected'),
    speed: () => AVERAGES.filter((key) => series.points.some((p) => p.metrics[key] != null)).map((key) => ({
      key, name: t(`analytics.metrics.${key}`), color: SERIES[0], read: (m: PeriodMetrics) => (m[key] == null ? null : Math.round(m[key] / 360) / 10),
    })),
    payments: () => [...count(['payments_succeeded']), ...money('payments_collected')],
    investment: () => count(['investment_projects_published', 'investment_opportunities_published', 'investment_interests']),
  }[active]();

  // These mix units or sizes, so each metric gets its own chart instead of sharing an axis.
  const separate = active === 'money' || active === 'speed' || active === 'payments';
  const focused = fields.find((f) => f.key === focus);
  const shown = focused ? [focused] : fields;
  const charts = separate ? shown.map((f) => [f]) : shown.length ? [shown] : [];

  const data = series.points.map((point, i) => {
    const before = series.previous_points?.[i]?.metrics;
    const row: Record<string, string | number | null> = { label: fmtBucket(point.start) };
    for (const f of fields) {
      row[f.key] = f.read(point.metrics);
      row[`prev_${f.key}`] = before ? f.read(before) : null;
    }
    return row;
  });
  const complete = series.points.map((p) => isCompleteBucket(p, series.interval));
  const summaries = fields.map((f) => ({ field: f, stats: summarize(series.points.map((p) => f.read(p.metrics)), complete) }));

  return (
    <Panel title={t('analytics.trend')}
      description={active === 'speed' ? `${t(`analytics.interval.${series.interval}`)} · ${t('analytics.stats.hours')}` : t(`analytics.interval.${series.interval}`)}>
      <div className="mb-5">
        <Segmented
          label={t('analytics.trend')}
          value={active}
          onChange={(next) => { setGroup(next); setFocus(null); }}
          options={groups.map((value) => ({ value, label: t(`analytics.trendGroups.${value}`) }))}
        />
      </div>
      {!charts.length && <ChartEmpty message={t('analytics.emptyChart')} />}
      <div className="space-y-6">
        {charts.map((list) => (
          <div key={list.map((f) => f.key).join()}>
            {list.length === 1 && !series.previous_points && <p className="mb-2 text-[12.5px] font-medium text-ink-700">{list[0]!.name}</p>}
            <TrendChart data={data} series={list} decimals={separate} height={charts.length > 1 ? 150 : 280}
              previousName={series.previous_points ? t('analytics.previousPeriod') : undefined} />
          </div>
        ))}
      </div>

      {fields.length > 0 && (
        <>
          {fields.length > 1 && (
            <div className="mt-6 flex flex-wrap gap-1.5">
              {[{ key: null, name: t('analytics.stats.all') }, ...fields].map((f) => {
                const on = (focused?.key ?? null) === f.key;
                return (
                  <button key={f.key ?? 'all'} type="button" aria-pressed={on} onClick={() => setFocus(f.key)}
                    className={cn('h-8 rounded-full border px-3 text-[12.5px] transition-colors',
                      on ? 'border-ink-900 bg-ink-900 text-surface' : 'border-line-strong text-ink-600 hover:border-ink-300 hover:text-ink-950')}>
                    {f.name}
                  </button>
                );
              })}
            </div>
          )}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-[13px]">
              <thead className="text-xs text-ink-500">
                <tr className="[&>th]:whitespace-nowrap [&>th]:pb-2 [&>th]:font-normal [&>th:not(:first-child)]:ps-4 [&>th:not(:first-child)]:text-end">
                  <th scope="col" className="text-start">{t('analytics.columns.metric')}</th>
                  {active !== 'speed' && <th scope="col">{t('analytics.stats.total')}</th>}
                  <th scope="col">{t(`analytics.stats.average.${series.interval}`)}</th>
                  <th scope="col" className="hidden sm:table-cell">{t('analytics.stats.median')}</th>
                  <th scope="col">{t('analytics.stats.peak')}</th>
                  <th scope="col" className="hidden sm:table-cell" title={t('analytics.stats.deviationHint')}>{t('analytics.stats.deviation')}</th>
                </tr>
              </thead>
              <tbody>
                {summaries.map(({ field, stats }) => (
                  <tr key={field.key} className="num border-t border-line text-ink-700 [&>*]:py-2.5 [&>td]:whitespace-nowrap [&>td]:ps-4 [&>td]:text-end">
                    <th scope="row" className="text-start font-normal text-ink-800">{field.name}</th>
                    {active !== 'speed' && <td className="font-semibold text-ink-950">{stats ? oneDecimal(stats.total) : '—'}</td>}
                    <td className={cn(active === 'speed' && 'font-semibold text-ink-950')}>{stats ? oneDecimal(stats.average) : '—'}</td>
                    <td className="hidden sm:table-cell">{stats ? oneDecimal(stats.median) : '—'}</td>
                    <td>
                      {stats && stats.peak > 0
                        ? <><span className="inline-block">{oneDecimal(stats.peak)}</span><span className="ms-1.5 inline-block text-xs text-ink-500">{fmtBucket(series.points[stats.peakIndex]!.start)}</span></>
                        : '—'}
                    </td>
                    <td className="hidden sm:table-cell">{stats?.deviation != null ? <bdi dir="ltr">±{oneDecimal(stats.deviation)}</bdi> : '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {complete.includes(false) && <p className="mt-2 text-xs text-ink-500">{t('analytics.stats.partial')}</p>}
        </>
      )}
    </Panel>
  );
}

/** The six figures to read first, each beside its shape over the period. */
function Headline({ report, series, scale }: { report: MetricsReport; series: MetricsSeries | null; scale: number }) {
  const { t } = useTranslation();
  const prev = report.previous_metrics;
  return (
    <section aria-label={t('analytics.headline')}>
      <Board className="grid-cols-2 md:grid-cols-3 2xl:grid-cols-6">
        {HEADLINE.map((key) => (
          <div key={key} className={cn('flex flex-col py-5', GUTTER, '2xl:px-6 2xl:first:ps-9 2xl:last:pe-9')}>
            <p className="truncate text-[13px] text-ink-600">{t(`analytics.metrics.${key}`)}</p>
            <div className="mt-3 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
              <span className={cn(FIGURE, 'text-[32px]')}><CountUp value={report.metrics[key]} /></span>
              <Delta current={report.metrics[key]} previous={prev?.[key]} scale={scale} count />
            </div>
            {prev && <p className="num mt-2 text-xs text-ink-500">{t('analytics.previousValue', { n: fmtNumber(prev[key]) })}</p>}
            {series && <div className="mt-auto pt-4"><Sparkline values={series.points.map((p) => p.metrics[key])} /></div>}
          </div>
        ))}
      </Board>
    </section>
  );
}

const MOVEMENT = [
  'requests_submitted', 'genuine_requests', 'listings_published', 'office_contact_clicks', 'inquiries', 'service_requests', 'deals',
  'offices_verified', 'trials_started', 'subscriptions_activated', 'trial_conversions',
  'payments_succeeded', 'investment_interests',
] as const satisfies readonly (keyof PeriodMetrics)[];

function Movement({ report, scale }: { report: MetricsReport; scale: number }) {
  const { t } = useTranslation();
  const prev = report.previous_metrics;
  const rows = prev === null ? [] : MOVEMENT.flatMap((key) => {
    const current = report.metrics[key];
    const before = prev[key];
    if (current === undefined || before === undefined || current + before === 0) return [];
    const d = change(current, before, scale)!;
    return [{
      key, label: t(`analytics.metrics.${key}`), change: d, notable: isNotable(current, before, scale),
      value: !Number.isFinite(d) ? t('analytics.newValue') : fmtDelta(d),
      detail: `${t('analytics.currentPeriod')}: ${fmtNumber(current)} · ${t('analytics.previousPeriod')}: ${fmtNumber(before)}`,
    }];
  }).sort((a, b) => (a.change === b.change ? 0 : b.change - a.change));

  return (
    <Panel title={t('analytics.movement')} description={t('analytics.movementHint')}>
      {rows.length === 0
        ? <ChartEmpty message={prev ? t('analytics.emptyChart') : t('analytics.noPrevious')} />
        : (
          <>
            <MovementChart rows={rows} legend={{ up: t('analytics.movementLegend.up'), down: t('analytics.movementLegend.down'), normal: t('analytics.movementLegend.normal') }} />
            <p className="mt-4 text-xs leading-relaxed text-ink-500">{t('analytics.movementNote')}</p>
          </>
        )}
    </Panel>
  );
}

function PeriodBar({ preset, onPreset, from, to, onFrom, onTo, issue, report }: {
  preset: Preset; onPreset: (v: Preset) => void;
  from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void;
  issue: 'invalid' | 'tooLong' | null; report?: MetricsReport;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex flex-col gap-3 border-b border-line py-3', GUTTER)}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segmented
          label={t('analytics.period')}
          value={preset}
          onChange={onPreset}
          options={(['d7', 'd30', 'd90', 'month', 'custom'] as const).map((value) => ({ value, label: t(`analytics.presets.${value}`) }))}
        />
        {preset === 'custom' && (
          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-[12.5px] text-ink-500">
              {t('ui.from')}
              <input type="date" aria-label={t('analytics.customFrom')} className={cn(inputClass, 'h-9 w-auto py-0')} value={from} onChange={(e) => onFrom(e.target.value)} />
            </label>
            <label className="flex items-center gap-2 text-[12.5px] text-ink-500">
              {t('ui.to')}
              <input type="date" aria-label={t('analytics.customTo')} className={cn(inputClass, 'h-9 w-auto py-0')} value={to} onChange={(e) => onTo(e.target.value)} />
            </label>
          </div>
        )}
      </div>
      {issue ? (
        <p role="alert" className="text-[12.5px] text-red-700">{issue === 'tooLong' ? t('analytics.rangeTooLong') : t('analytics.rangeInvalid')}</p>
      ) : report ? (
        <p className="num flex flex-col gap-0.5 text-[12.5px] text-ink-500 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-4">
          <span>{t('analytics.range', { from: fmtPeriodDate(report.period.from), to: fmtPeriodDate(report.period.to) })}</span>
          <span>
            {report.previous_period
              ? t('analytics.comparedWith', { from: fmtPeriodDate(report.previous_period.from), to: fmtPeriodDate(report.previous_period.to) })
              : t('analytics.noPrevious')}
          </span>
          {periodScale(report.period, report.previous_period) !== 1 && <span>{t('analytics.scaled')}</span>}
        </p>
      ) : null}
    </div>
  );
}

function PeriodReport({ report, series, seriesPending, seriesError, onRetrySeries, stale }: {
  report: MetricsReport; series: MetricsSeries | null; seriesPending: boolean; seriesError: unknown; onRetrySeries: () => void; stale: boolean;
}) {
  const { t } = useTranslation();
  const m = report.metrics;
  const prev = report.previous_metrics;
  const scale = periodScale(report.period, report.previous_period);
  const days = elapsedDays(report.period);
  const trendLeads = seriesPending || Boolean(seriesError) || series !== null;
  const counts = (keys: readonly CountKey[]): LedgerRow[] =>
    keys.map((key) => ({ key, label: t(`analytics.metrics.${key}`), current: m[key], previous: prev?.[key] }));

  return (
    <div className={cn('transition-opacity', stale && 'opacity-60')}>
      <Headline report={report} series={series} scale={scale} />

      {/* Without a time series (the endpoint may not be published) the change chart leads; without an earlier period too, the rates do. */}
      <Board className="xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {seriesPending
          ? <Panel title={t('analytics.trend')}><div aria-busy><Skeleton className="h-[320px] w-full" /></div></Panel>
          : seriesError ? <Panel title={t('analytics.trend')}><ErrorState error={seriesError} onRetry={onRetrySeries} /></Panel>
          : series ? <TrendBlock series={series} />
          : prev ? <Movement report={report} scale={scale} />
          : <Rates metrics={m} previous={prev} />}
        <Targets report={report} days={days} />
      </Board>

      {trendLeads && prev ? (
        <Board className="xl:grid-cols-2">
          <Movement report={report} scale={scale} />
          <Rates metrics={m} previous={prev} />
        </Board>
      ) : (trendLeads || prev) && (
        <Board><Rates metrics={m} previous={prev} wide /></Board>
      )}

      <Board className="xl:grid-cols-2">
        <Ledger title={t('analytics.demand')} scale={scale} days={days}
          rows={counts(['requests_submitted', 'genuine_requests', 'listings_published', 'office_contact_clicks', 'inquiries', 'service_requests'])} />
        <Ledger title={t('analytics.conversion')} scale={scale} days={days} rows={[
          ...counts(['deals', 'offices_verified', 'trials_started', 'subscriptions_activated', 'trial_conversions']),
          ...moneyRows(t('analytics.metrics.commissions_collected'), m.commissions_collected, prev?.commissions_collected),
        ]} />
      </Board>

      <Board className="xl:grid-cols-2">
        {m.payments_succeeded !== undefined && (
          <Ledger title={t('analytics.payments')} scale={scale} days={days} rows={[
            { key: 'succeeded', label: t('analytics.metrics.payments_succeeded'), current: m.payments_succeeded, previous: prev?.payments_succeeded },
            ...Object.entries(m.payments_by_purpose ?? {}).map(([purpose, n]) => ({
              key: purpose, label: t(`analytics.purposes.${purpose}`, { defaultValue: purpose }), current: n, previous: prev?.payments_by_purpose?.[purpose],
            })),
            ...(m.payments_collected ? moneyRows(t('analytics.metrics.payments_collected'), m.payments_collected, prev?.payments_collected) : []),
          ]} />
        )}
        <div className={cn('divide-y divide-line', m.payments_succeeded === undefined && 'xl:col-span-2')}>
          <Ledger title={t('analytics.speed')} rows={AVERAGES.filter((key) => m[key] !== undefined).map((key) => ({
            key, label: t(`analytics.metrics.${key}`), current: m[key] ?? null, previous: prev ? prev[key] : undefined,
            format: (v) => formatDuration(v, t), lowerIsBetter: true, bar: false,
          }))} />
          {m.investment_interests !== undefined && (
            <Ledger title={t('analytics.investment')} scale={scale} days={days} rows={(['investment_projects_published', 'investment_opportunities_published', 'investment_interests'] as const).map((key) => ({
              key, label: t(`analytics.metrics.${key}`), current: m[key] ?? 0, previous: prev?.[key],
            }))} />
          )}
        </div>
      </Board>
    </div>
  );
}

/** When the target is met if the period's daily pace holds. Only for a period that runs up to now. */
function TargetForecast({ report, days }: { report: MetricsReport; days: number }) {
  const { t } = useTranslation();
  const { achieved, target } = report.targets.genuine_requests;
  if (achieved >= target || days < 1 || Date.parse(report.period.to) < Date.now() - DAY) return null;
  const pace = report.metrics.genuine_requests / days;
  const left = daysToTarget(achieved, target, pace);
  const text = left === null ? t('analytics.etaNone')
    : left > 5 * 365 ? t('analytics.etaFar', { pace: fmtNumber(Math.round(pace * 100) / 100) })
    : t('analytics.eta', { pace: oneDecimal(pace), date: fmtDate(new Date(Date.now() + left * DAY).toISOString()) });
  return <p className="mt-3 rounded-[10px] bg-paper px-3 py-2.5 text-[12.5px] leading-relaxed text-ink-700">{text}</p>;
}

function Targets({ report, days }: { report: MetricsReport; days: number }) {
  const { t } = useTranslation();
  return (
    <Panel title={t('analytics.targets')} description={t('analytics.targetsHint')}>
      <div className="space-y-9 pt-3">
        {(['genuine_requests', 'subscribed_offices'] as const).map((key) => {
          const { achieved, target } = report.targets[key];
          const left = Math.max(0, target - achieved);
          const pct = target > 0 ? Math.min(1, achieved / target) : 0;
          return (
            <div key={key}>
              <p className="text-[13.5px] font-medium text-ink-900">{t(`analytics.targetKeys.${key}`)}</p>
              <p className="mt-0.5 text-[12.5px] text-ink-500">{t(`analytics.targetHints.${key}`)}</p>
              <div className="mb-3 mt-4 flex items-baseline justify-between gap-3">
                <span className={cn(FIGURE, 'text-[40px]')}><CountUp value={achieved} /></span>
                <span className="num text-[13px] font-medium text-ink-700">{fmtPercent(pct, 0)}</span>
              </div>
              <Meter value={pct} label={t(`analytics.targetKeys.${key}`)} />
              <div className="num mt-2 flex justify-between gap-3 text-[12.5px] text-ink-500">
                <span>{left === 0 ? t('analytics.reached') : t('analytics.remaining', { n: fmtNumber(left) })}</span>
                <span>{t('analytics.ofTarget', { achieved: fmtNumber(achieved), target: fmtNumber(target) })}</span>
              </div>
              {key === 'genuine_requests' && <TargetForecast report={report} days={days} />}
            </div>
          );
        })}
      </div>
    </Panel>
  );
}

interface LedgerRow {
  key: string;
  label: string;
  current: number | null;
  /** undefined: there is no earlier period; null: it had no data. */
  previous?: number | null;
  format?: (value: number | null) => string;
  lowerIsBetter?: boolean;
  /** An event count: gets a size bar, a daily average and the chance check. Off for money and durations. */
  bar?: boolean;
}

function moneyRows(label: string, value: MoneyByCurrency, previous?: MoneyByCurrency | null): LedgerRow[] {
  const currencies = [...new Set([...Object.keys(value), ...Object.keys(previous ?? {})])].sort();
  if (!currencies.length) return [{ key: 'money', label, current: null, bar: false }];
  return currencies.map((code) => ({
    key: `money_${code}`, label, current: Number(value[code] ?? 0), previous: previous ? Number(previous[code] ?? 0) : undefined,
    format: (v) => (v === null ? '—' : fmtAmount(v, code)), bar: false,
  }));
}

/** Period figures beside the previous period. The bar compares rows of one unit within the panel. */
function Ledger({ title, rows, scale = 1, days = 0 }: { title: string; rows: LedgerRow[]; scale?: number; days?: number }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...rows.filter((r) => r.bar !== false).map((r) => r.current ?? 0));
  const perDay = days >= 1 && rows.some((r) => r.bar !== false);
  const show = (row: LedgerRow, v: number | null | undefined) => (v === undefined ? '—' : row.format ? row.format(v) : v === null ? '—' : fmtNumber(v));
  return (
    <Panel title={title}>
      <table className="w-full text-[13.5px]">
        <thead className="text-xs text-ink-500">
          <tr className="[&>th]:pb-2 [&>th]:font-normal">
            <th scope="col" className="text-start">{t('analytics.columns.metric')}</th>
            <th scope="col" className="ps-4 text-end">{t('analytics.currentPeriod')}</th>
            <th scope="col" className="hidden ps-4 text-end sm:table-cell">{t('analytics.previousPeriod')}</th>
            {perDay && <th scope="col" className="hidden whitespace-nowrap ps-4 text-end sm:table-cell">{t('analytics.columns.perDay')}</th>}
            <th scope="col" className="ps-4 text-end">{t('analytics.columns.change')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-line [&>*]:py-3">
              <th scope="row" className="w-2/5 text-start font-normal text-ink-800">
                {row.label}
                {row.bar !== false && (
                  <span aria-hidden className="grow-bar mt-2 block h-1 rounded-e-[4px] bg-ink-300" style={{ width: `${((row.current ?? 0) / max) * 100}%` }} />
                )}
              </th>
              <td className="num whitespace-nowrap ps-4 text-end text-[15px] font-semibold text-ink-950">{show(row, row.current)}</td>
              <td className="num hidden whitespace-nowrap ps-4 text-end text-ink-500 sm:table-cell">{show(row, row.previous)}</td>
              {perDay && <td className="num hidden whitespace-nowrap ps-4 text-end text-ink-500 sm:table-cell">{row.bar === false || row.current === null ? '' : fmtNumber(Math.round((row.current / days) * 100) / 100)}</td>}
              <td className="whitespace-nowrap ps-4 text-end">{row.current !== null && <Delta current={row.current} previous={row.previous} invert={row.lowerIsBetter} scale={row.lowerIsBetter ? 1 : scale} count={row.bar !== false} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

function Delta({ current, previous, invert, scale = 1, count = false }: {
  current: number; previous?: number | null; invert?: boolean; scale?: number;
  /** An event count: a change small enough to be chance is shown in grey. */
  count?: boolean;
}) {
  const { t } = useTranslation();
  const d = change(current, previous, scale);
  if (d === null) return previous === undefined ? null : <span className="text-[12px] text-ink-400">{t('analytics.noBaseline')}</span>;
  const chance = count && !isNotable(current, previous ?? 0, scale);
  if (!Number.isFinite(d)) return <span className={cn('text-[12px] font-medium', chance ? 'text-ink-500' : 'text-green-700')}>{t('analytics.newValue')}</span>;
  if (d === 0) return <span className="text-[12px] text-ink-400">{t('analytics.unchanged')}</span>;
  const improved = invert ? d < 0 : d > 0;
  return (
    <span title={chance ? t('analytics.normalVariation') : undefined}
      className={cn('num text-[12.5px] font-medium', chance ? 'text-ink-500' : improved ? 'text-green-700' : 'text-red-700')}>
      {fmtDelta(d)}
      {invert && <span className="ms-1 font-normal text-ink-400">{d < 0 ? t('analytics.faster') : t('analytics.slower')}</span>}
    </span>
  );
}

function Rates({ metrics, previous, wide }: { metrics: PeriodMetrics; previous: PeriodMetrics | null; wide?: boolean }) {
  const { t } = useTranslation();
  const rows = ([
    { key: 'acceptance', part: 'genuine_requests', whole: 'requests_submitted' },
    { key: 'deal', part: 'deals', whole: 'inquiries' },
    { key: 'trial', part: 'trial_conversions', whole: 'trials_started' },
    // Clicks per listing, not a share: no bar, and the change is relative.
    { key: 'contact', part: 'office_contact_clicks', whole: 'listings_published', raw: true },
  ] as const).map((row) => ({
    ...row,
    raw: 'raw' in row,
    current: ratio(metrics[row.part], metrics[row.whole]),
    before: previous ? ratio(previous[row.part], previous[row.whole]) : null,
  }));
  return (
    <section className="flex flex-col">
      <SectionHeader title={t('analytics.rates')} description={previous ? t('analytics.ratesHint') : undefined} />
      <div className={cn('mt-2 grid flex-1 gap-px border-t border-line bg-line sm:grid-cols-2 [&>*]:bg-surface', wide && 'xl:grid-cols-4')}>
        {rows.map((row) => (
          <div key={row.key} className={cn('py-5', GUTTER)}>
            <p className="text-[13.5px] font-medium text-ink-900">{t(`analytics.rateKeys.${row.key}`)}</p>
            <div className="mt-4 flex items-baseline justify-between gap-3">
              <span className={cn(FIGURE, 'text-[30px]')}>
                {row.current === null ? '—' : row.raw ? oneDecimal(row.current) : fmtPercent(row.current)}
              </span>
              {row.current !== null && row.before !== null && (row.raw
                ? <span className="num text-[12.5px] font-medium text-ink-600">{row.before > 0 ? fmtDelta(row.current / row.before - 1) : '—'}</span>
                : <span className="num text-[12.5px] font-medium text-ink-600">{t('analytics.points', { n: fmtSigned((row.current - row.before) * 100) })}</span>)}
            </div>
            {!row.raw && (
              <span aria-hidden className="mt-4 block h-1.5 overflow-hidden rounded-[4px] bg-ink-100">
                <span className="grow-bar block h-full rounded-[4px] bg-ink-400" style={{ width: `${Math.min(1, row.current ?? 0) * 100}%` }} />
              </span>
            )}
            <p className="num mt-3 text-[12.5px] text-ink-700">
              {row.raw
                ? `${fmtNumber(metrics[row.part])} / ${fmtNumber(metrics[row.whole])}`
                : t('analytics.ofTarget', { achieved: fmtNumber(metrics[row.part]), target: fmtNumber(metrics[row.whole]) })}
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-ink-500">{t(`analytics.rateKeys.${row.key}Hint`)}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function formatDuration(seconds: number | null, t: ReturnType<typeof useTranslation>['t']) {
  if (seconds === null) return t('analytics.duration.none');
  if (seconds < 60) return t('analytics.duration.seconds', { n: fmtNumber(seconds) });
  if (seconds < 3600) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return s ? t('analytics.duration.minutesSeconds', { m: fmtNumber(m), s: fmtNumber(s) }) : t('analytics.duration.minutes', { n: fmtNumber(m) });
  }
  if (seconds < 86_400) {
    const h = Math.floor(seconds / 3600);
    const m = Math.round((seconds % 3600) / 60);
    return m ? t('analytics.duration.hoursMinutes', { h: fmtNumber(h), m: fmtNumber(m) }) : t('analytics.duration.hours', { n: fmtNumber(h) });
  }
  const d = Math.floor(seconds / 86_400);
  const h = Math.round((seconds % 86_400) / 3600);
  return h ? t('analytics.duration.daysHours', { d: fmtNumber(d), h: fmtNumber(h) }) : t('analytics.duration.days', { n: fmtNumber(d) });
}

const SNAPSHOT: { key: string; icon: ReactNode; metrics: OverviewMetric[] }[] = [
  { key: 'team', icon: <Shield />, metrics: ['staff_active', 'staff_suspended', 'roles_total'] },
  { key: 'customers', icon: <Users />, metrics: ['customers_active', 'customers_suspended'] },
  { key: 'offices', icon: <Building2 />, metrics: ['organizations_verified', 'organizations_suspended', 'organization_verifications_pending'] },
  { key: 'commerce', icon: <Wallet />, metrics: ['subscriptions_active', 'promotions_active'] },
];

function Snapshot({ metrics, showHeading }: { metrics: OverviewMetrics; showHeading: boolean }) {
  const { t } = useTranslation();
  const groups = SNAPSHOT
    .map((g) => ({ ...g, metrics: g.metrics.filter((key) => metrics[key] !== undefined) }))
    .filter((g) => g.metrics.length > 0);

  if (groups.length === 0) {
    return showHeading ? null : <Empty icon={<BarChart3 />} message={t('kpis.none')} description={t('kpis.noneHint')} />;
  }

  return (
    <>
      {showHeading && <SectionHeader title={t('analytics.snapshot')} description={t('analytics.snapshotHint')} className="border-b border-line pt-7" />}
      <Board className={cn('sm:grid-cols-2', groups.length > 2 && 'xl:grid-cols-4')}>
        {groups.map((g) => (
          <Panel key={g.key} icon={g.icon} title={t(`kpis.groups.${g.key}`)}>
            <dl>
              {g.metrics.map((key) => (
                <div key={key} className="flex items-baseline justify-between gap-3 border-b border-line py-2.5 last:border-b-0">
                  <dt className="text-[13px] text-ink-600">{t(`kpis.metrics.${key}`)}</dt>
                  <dd className="num text-[17px] font-semibold text-ink-950">{fmtNumber(metrics[key]!)}</dd>
                </div>
              ))}
            </dl>
          </Panel>
        ))}
      </Board>
    </>
  );
}

function MetricsSkeleton() {
  return (
    <div aria-busy>
      <Board className="xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {[0, 1].map((i) => <div key={i} className={cn('space-y-4 py-6', GUTTER)}><Skeleton className="h-4 w-36" /><Skeleton className="h-[320px] w-full" /></div>)}
      </Board>
    </div>
  );
}

function SnapshotSkeleton() {
  return (
    <div aria-busy>
      <Board className="sm:grid-cols-2 xl:grid-cols-4">
        {[0, 1, 2, 3].map((i) => <div key={i} className={cn('space-y-4 py-6', GUTTER)}><Skeleton className="h-4 w-28" /><Skeleton className="h-20 w-full" /></div>)}
      </Board>
    </div>
  );
}
