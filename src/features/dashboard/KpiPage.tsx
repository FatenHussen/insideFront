import { useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  BarChart3, Building2, ClipboardCheck, Handshake, Home, Inbox, Shield, Sparkles, TrendingUp, Users, Wallet,
} from 'lucide-react';
import { api } from '@/api';
import type { MetricsReport, MetricsSeries, MoneyByCurrency, OverviewMetric, OverviewMetrics, PeriodMetrics, ReviewQueue } from '@/domain/types';
import { ChartEmpty, Meter, SERIES, ShareBar, TrendChart } from '@/features/dashboard/kpiCharts';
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
import { fmtAmount, fmtDelta, fmtNumber, fmtPercent } from '@/lib/format';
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

      <WorkQueue review={canReview ? review.data : undefined} />

      {canView && (
        issue ? null
          : metrics.isPending ? <MetricsSkeleton />
          : metrics.isError ? <ErrorState error={metrics.error} onRetry={() => metrics.refetch()} />
          : metrics.data ? (
            <PeriodReport
              report={metrics.data}
              series={series.data ?? null}
              seriesPending={series.isPending}
              stale={metrics.isPlaceholderData || series.isPlaceholderData}
            />
          ) : null
      )}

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

type TrendGroup = 'demand' | 'conversion' | 'money' | 'speed' | 'payments' | 'investment';

function TrendBlock({ series }: { series: MetricsSeries | null }) {
  const { t } = useTranslation();
  const [group, setGroup] = useState<TrendGroup>('demand');
  if (series === null) {
    return <Panel title={t('analytics.trend')}><ChartEmpty message={t('analytics.trendUnavailable')} /></Panel>;
  }

  const sample = series.points[0]?.metrics;
  const groups = ([
    'demand', 'conversion', 'money', 'speed',
    sample?.payments_succeeded !== undefined ? 'payments' : null,
    sample?.investment_interests !== undefined ? 'investment' : null,
  ] as const).filter((g): g is TrendGroup => g !== null);

  const active = groups.includes(group) ? group : 'demand';
  const moneyKeys = [...new Set(series.points.flatMap((p) => Object.keys(p.metrics.commissions_collected)))].sort();
  const payKeys = [...new Set(series.points.flatMap((p) => Object.keys(p.metrics.payments_collected ?? {})))].sort();

  const data = series.points.map((point, i) => {
    const prev = series.previous_points?.[i]?.metrics;
    const row: Record<string, string | number | null> = { label: fmtBucket(point.start) };
    const put = (key: string, value: number | null | undefined, prevValue?: number | null) => {
      row[key] = value ?? null;
      if (series.previous_points) row[`prev_${key}`] = prevValue ?? null;
    };
    if (active === 'demand') {
      put('requests_submitted', point.metrics.requests_submitted, prev?.requests_submitted);
      put('genuine_requests', point.metrics.genuine_requests, prev?.genuine_requests);
      put('listings_published', point.metrics.listings_published, prev?.listings_published);
      put('inquiries', point.metrics.inquiries, prev?.inquiries);
    } else if (active === 'conversion') {
      put('deals', point.metrics.deals, prev?.deals);
      put('offices_verified', point.metrics.offices_verified, prev?.offices_verified);
      put('subscriptions_activated', point.metrics.subscriptions_activated, prev?.subscriptions_activated);
      put('trial_conversions', point.metrics.trial_conversions, prev?.trial_conversions);
    } else if (active === 'money') {
      for (const code of moneyKeys) {
        put(`m_${code}`, Number(point.metrics.commissions_collected[code] ?? 0), prev ? Number(prev.commissions_collected[code] ?? 0) : undefined);
      }
    } else if (active === 'speed') {
      put('average_review_seconds', point.metrics.average_review_seconds == null ? null : Math.round((point.metrics.average_review_seconds / 3600) * 10) / 10, prev?.average_review_seconds == null ? null : Math.round((prev.average_review_seconds / 3600) * 10) / 10);
      put('average_first_offer_seconds', point.metrics.average_first_offer_seconds == null ? null : Math.round((point.metrics.average_first_offer_seconds / 3600) * 10) / 10, prev?.average_first_offer_seconds == null ? null : Math.round((prev.average_first_offer_seconds / 3600) * 10) / 10);
    } else if (active === 'payments') {
      put('payments_succeeded', point.metrics.payments_succeeded, prev?.payments_succeeded);
      for (const code of payKeys) {
        put(`p_${code}`, Number(point.metrics.payments_collected?.[code] ?? 0), prev ? Number(prev.payments_collected?.[code] ?? 0) : undefined);
      }
    } else {
      put('investment_projects_published', point.metrics.investment_projects_published, prev?.investment_projects_published);
      put('investment_opportunities_published', point.metrics.investment_opportunities_published, prev?.investment_opportunities_published);
      put('investment_interests', point.metrics.investment_interests, prev?.investment_interests);
    }
    return row;
  });

  const counts = active === 'demand'
    ? (['requests_submitted', 'genuine_requests', 'listings_published', 'inquiries'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: SERIES[i]! }))
    : active === 'conversion'
      ? (['deals', 'offices_verified', 'subscriptions_activated', 'trial_conversions'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: SERIES[i]! }))
      : active === 'speed'
        ? (['average_review_seconds', 'average_first_offer_seconds'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: SERIES[i]! }))
        : active === 'payments'
          ? (['payments_succeeded'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: SERIES[i]! }))
          : active === 'investment'
            ? (['investment_projects_published', 'investment_opportunities_published', 'investment_interests'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: SERIES[i]! }))
            : [];
  // Money is one chart per currency: amounts in different currencies never share an axis.
  const money = active === 'money' ? moneyKeys.map((code) => ({ code, key: `m_${code}` }))
    : active === 'payments' ? payKeys.map((code) => ({ code, key: `p_${code}` })) : [];

  return (
    <Panel title={t('analytics.trend')} description={t(`analytics.interval.${series.interval}`)}>
      <div className="mb-5">
        <Segmented
          label={t('analytics.trend')}
          value={active}
          onChange={setGroup}
          options={groups.map((value) => ({ value, label: t(`analytics.trendGroups.${value}`) }))}
        />
      </div>
      {!counts.length && !money.length && <ChartEmpty message={t('analytics.emptyChart')} />}
      {counts.length > 0 && (
        <>
          {counts.length === 1 && <p className="mb-2 text-[12.5px] font-medium text-ink-700">{counts[0]!.name}</p>}
          <TrendChart data={data} series={counts} decimals={active === 'speed'} height={money.length ? 150 : 280} />
        </>
      )}
      {money.map(({ code, key }) => (
        <div key={code} className="mt-4 first:mt-0">
          <p className="mb-2 text-[12.5px] font-medium text-ink-700">{code}</p>
          <TrendChart data={data} series={[{ key, name: code, color: SERIES[0] }]} height={150} decimals />
        </div>
      ))}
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
        </p>
      ) : null}
    </div>
  );
}

function PeriodReport({ report, series, seriesPending, stale }: {
  report: MetricsReport; series: MetricsSeries | null; seriesPending: boolean; stale: boolean;
}) {
  const { t } = useTranslation();
  const m = report.metrics;
  const prev = report.previous_metrics;
  const counts = (keys: readonly CountKey[]): LedgerRow[] =>
    keys.map((key) => ({ key, label: t(`analytics.metrics.${key}`), current: m[key], previous: prev?.[key] }));

  return (
    <div className={cn('transition-opacity', stale && 'opacity-60')}>
      <Board className="xl:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
        {seriesPending
          ? <Panel title={t('analytics.trend')}><div aria-busy><Skeleton className="h-[320px] w-full" /></div></Panel>
          : <TrendBlock series={series} />}
        <Targets report={report} />
      </Board>

      <Board className="xl:grid-cols-2">
        <Ledger title={t('analytics.demand')}
          rows={counts(['requests_submitted', 'genuine_requests', 'listings_published', 'office_contact_clicks', 'inquiries', 'service_requests'])} />
        <Ledger title={t('analytics.conversion')} rows={[
          ...counts(['deals', 'offices_verified', 'trials_started', 'subscriptions_activated', 'trial_conversions']),
          ...moneyRows(t('analytics.metrics.commissions_collected'), m.commissions_collected, prev?.commissions_collected),
        ]} />
      </Board>

      <Rates metrics={m} previous={prev} />

      <Board className="xl:grid-cols-2">
        {m.payments_succeeded !== undefined && (
          <Ledger title={t('analytics.payments')} rows={[
            { key: 'succeeded', label: t('analytics.metrics.payments_succeeded'), current: m.payments_succeeded, previous: prev?.payments_succeeded },
            ...Object.entries(m.payments_by_purpose ?? {}).map(([purpose, n]) => ({
              key: purpose, label: t(`analytics.purposes.${purpose}`, { defaultValue: purpose }), current: n, previous: prev?.payments_by_purpose?.[purpose],
            })),
            ...(m.payments_collected ? moneyRows(t('analytics.metrics.payments_collected'), m.payments_collected, prev?.payments_collected) : []),
          ]} />
        )}
        <div className={cn('divide-y divide-line', m.payments_succeeded === undefined && 'xl:col-span-2')}>
          <Ledger title={t('analytics.speed')} rows={(['average_review_seconds', 'average_first_offer_seconds'] as const).map((key) => ({
            key, label: t(`analytics.metrics.${key}`), current: m[key], previous: prev ? prev[key] : undefined,
            format: (v) => formatDuration(v, t), lowerIsBetter: true, bar: false,
          }))} />
          {m.investment_interests !== undefined && (
            <Ledger title={t('analytics.investment')} rows={(['investment_projects_published', 'investment_opportunities_published', 'investment_interests'] as const).map((key) => ({
              key, label: t(`analytics.metrics.${key}`), current: m[key] ?? 0, previous: prev?.[key],
            }))} />
          )}
        </div>
      </Board>
    </div>
  );
}

function Targets({ report }: { report: MetricsReport }) {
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
  /** Draw the size bar; off for rows whose unit differs from the rest. */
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
function Ledger({ title, rows }: { title: string; rows: LedgerRow[] }) {
  const { t } = useTranslation();
  const max = Math.max(1, ...rows.filter((r) => r.bar !== false).map((r) => r.current ?? 0));
  const show = (row: LedgerRow, v: number | null | undefined) => (v === undefined ? '—' : row.format ? row.format(v) : v === null ? '—' : fmtNumber(v));
  return (
    <Panel title={title}>
      <table className="w-full text-[13.5px]">
        <thead className="text-xs text-ink-500">
          <tr className="[&>th]:pb-2 [&>th]:font-normal">
            <th scope="col" className="text-start">{t('analytics.columns.metric')}</th>
            <th scope="col" className="ps-4 text-end">{t('analytics.currentPeriod')}</th>
            <th scope="col" className="hidden ps-4 text-end sm:table-cell">{t('analytics.previousPeriod')}</th>
            <th scope="col" className="ps-4 text-end">{t('analytics.columns.change')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-t border-line [&>*]:py-3">
              <th scope="row" className="w-1/2 text-start font-normal text-ink-800">
                {row.label}
                {row.bar !== false && (
                  <span aria-hidden className="grow-bar mt-2 block h-1 rounded-e-[4px] bg-ink-300" style={{ width: `${((row.current ?? 0) / max) * 100}%` }} />
                )}
              </th>
              <td className="num whitespace-nowrap ps-4 text-end text-[15px] font-semibold text-ink-950">{show(row, row.current)}</td>
              <td className="num hidden whitespace-nowrap ps-4 text-end text-ink-500 sm:table-cell">{show(row, row.previous)}</td>
              <td className="whitespace-nowrap ps-4 text-end">{row.current !== null && <Delta current={row.current} previous={row.previous} invert={row.lowerIsBetter} />}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

function change(current: number, previous: number | null | undefined) {
  if (previous === null || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : Number.POSITIVE_INFINITY;
  return (current - previous) / previous;
}

function Delta({ current, previous, invert }: { current: number; previous?: number | null; invert?: boolean }) {
  const { t } = useTranslation();
  const d = change(current, previous);
  if (d === null) return previous === undefined ? null : <span className="text-[12px] text-ink-400">{t('analytics.noBaseline')}</span>;
  if (!Number.isFinite(d)) return <span className="text-[12px] font-medium text-green-700">{t('analytics.newValue')}</span>;
  if (d === 0) return <span className="text-[12px] text-ink-400">{t('analytics.unchanged')}</span>;
  const improved = invert ? d < 0 : d > 0;
  return (
    <span className={cn('num text-[12.5px] font-medium', improved ? 'text-green-700' : 'text-red-700')}>
      {fmtDelta(d)}
      {invert && <span className="ms-1 font-normal text-ink-400">{d < 0 ? t('analytics.faster') : t('analytics.slower')}</span>}
    </span>
  );
}

function Rates({ metrics, previous }: { metrics: PeriodMetrics; previous: PeriodMetrics | null }) {
  const { t } = useTranslation();
  const rows = [
    { key: 'acceptance' as const, current: ratio(metrics.genuine_requests, metrics.requests_submitted), before: previous ? ratio(previous.genuine_requests, previous.requests_submitted) : null },
    { key: 'deal' as const, current: ratio(metrics.deals, metrics.inquiries), before: previous ? ratio(previous.deals, previous.inquiries) : null },
    { key: 'trial' as const, current: ratio(metrics.trial_conversions, metrics.trials_started), before: previous ? ratio(previous.trial_conversions, previous.trials_started) : null },
    { key: 'contact' as const, current: ratio(metrics.office_contact_clicks, metrics.listings_published), before: previous ? ratio(previous.office_contact_clicks, previous.listings_published) : null, raw: true },
  ];
  return (
    <Board className="sm:grid-cols-2 xl:grid-cols-4">
      {rows.map((row) => (
        <div key={row.key} className={cn('py-6', GUTTER)}>
          <p className="text-[13.5px] font-medium text-ink-900">{t(`analytics.rateKeys.${row.key}`)}</p>
          <div className="mt-4 flex items-baseline justify-between gap-3">
            <span className={cn(FIGURE, 'text-[30px]')}>
              {row.current === null ? '—' : row.raw ? fmtNumber(Math.round(row.current * 10) / 10) : fmtPercent(row.current)}
            </span>
            {row.current !== null && row.before !== null && <Delta current={row.current} previous={row.before} />}
          </div>
          <p className="mt-3 text-[12.5px] leading-relaxed text-ink-500">{t(`analytics.rateKeys.${row.key}Hint`)}</p>
        </div>
      ))}
    </Board>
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
