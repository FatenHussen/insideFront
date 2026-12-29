import { useMemo, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  BadgeCheck, BarChart3, Building2, ClipboardCheck, Clock, Handshake, Home, Inbox, Megaphone, PauseCircle,
  Shield, Sparkles, Timer, TrendingUp, UserCheck, Users, Wallet,
} from 'lucide-react';
import { api } from '@/api';
import type { MetricsReport, MetricsSeries, MoneyByCurrency, OverviewMetric, OverviewMetrics, PeriodMetrics, ReviewQueue } from '@/domain/types';
import {
  CHART, ChartSection, CompareBars, DonutChart, Gauge, GroupedBars, HorizontalBars, TrendChart,
} from '@/features/dashboard/kpiCharts';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useNavCounters } from '@/features/notifications/useNavCounters';
import { PageHeader } from '@/components/ui/PageHeader';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { Empty, ErrorState, Skeleton } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { ExportButton } from '@/components/ui/ExportButton';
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

const RULED = 'grid sm:grid-cols-2 xl:grid-cols-3';
const CELL = 'border-b border-line';
const DAY = 86_400_000;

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

const ratio = (part: number, whole: number) => (whole > 0 ? part / whole : null);

function change(current: number, previous: number | null | undefined) {
  if (previous === null || previous === undefined) return null;
  if (previous === 0) return current === 0 ? 0 : Number.POSITIVE_INFINITY;
  return (current - previous) / previous;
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

      <WorkQueue />
      {canReview && review.data && <ReviewMix counts={review.data} />}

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

function WorkQueue() {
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

  return (
    <Section>
      <SectionHeader title={t('analytics.workQueue')} description={t('analytics.workQueueHint')} />
      <div className={cn(RULED, 'border-t border-line sm:grid-cols-2 xl:grid-cols-3')}>
        {items.map((item) => (
          <Link key={item.key} to={item.path} className={cn(CELL, 'group flex min-w-0 items-center justify-between gap-4 py-5 transition-colors hover:bg-paper', GUTTER)}>
            <div className="flex min-w-0 items-center gap-3">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-paper text-ink-600 ring-1 ring-line group-hover:text-brand-700">
                <item.icon className="size-4" aria-hidden />
              </span>
              <span className="truncate text-[13.5px] font-medium text-ink-800">{t(`nav.${item.key}`)}</span>
            </div>
            <span className={cn('num text-[26px] font-semibold tracking-tight', item.count ? 'text-ink-950' : 'text-ink-400')}>{fmtNumber(item.count ?? 0)}</span>
          </Link>
        ))}
      </div>
      <div className={cn('chart border-t border-line py-4', GUTTER)} dir="ltr">
        <HorizontalBars data={items.map((item) => ({ name: t(`nav.${item.key}`), value: item.count ?? 0 }))} />
      </div>
    </Section>
  );
}

function ReviewMix({ counts }: { counts: Partial<Record<ReviewQueue, number>> }) {
  const { t } = useTranslation();
  const data = (['new', 'edited', 'duplicate', 'reported', 'offices'] as const)
    .filter((key) => counts[key] !== undefined)
    .map((key) => ({ name: t(`review.queues.${key}`), value: counts[key] ?? 0 }));
  if (!data.length) return null;
  return (
    <ChartSection title={t('analytics.reviewMix')} description={t('analytics.reviewMixHint')}>
      <DonutChart data={data} empty={t('analytics.emptyChart')} />
    </ChartSection>
  );
}

const fmtBucket = (iso: string) =>
  new Intl.DateTimeFormat(i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn', { month: 'short', day: 'numeric', timeZone: 'UTC' }).format(new Date(iso));

type TrendGroup = 'demand' | 'conversion' | 'money' | 'speed' | 'payments' | 'investment';

function TrendBlock({ series }: { series: MetricsSeries | null }) {
  const { t } = useTranslation();
  const [group, setGroup] = useState<TrendGroup>('demand');
  if (series === null) {
    return (
      <Section>
        <SectionHeader title={t('analytics.trend')} description={t('analytics.trendUnavailable')} />
      </Section>
    );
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

  const palette = [CHART.ink, CHART.brand, CHART.green, CHART.amber];
  const seriesKeys = active === 'demand'
    ? (['requests_submitted', 'genuine_requests', 'listings_published', 'inquiries'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: palette[i]! }))
    : active === 'conversion'
      ? (['deals', 'offices_verified', 'subscriptions_activated', 'trial_conversions'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: palette[i]! }))
      : active === 'money'
        ? moneyKeys.map((code, i) => ({ key: `m_${code}`, name: code, color: palette[i % palette.length]! }))
        : active === 'speed'
          ? ([
            { key: 'average_review_seconds', name: t('analytics.metrics.average_review_seconds'), color: CHART.ink, kind: 'line' as const },
            { key: 'average_first_offer_seconds', name: t('analytics.metrics.average_first_offer_seconds'), color: CHART.brand, kind: 'line' as const },
          ])
          : active === 'payments'
            ? [
              { key: 'payments_succeeded', name: t('analytics.metrics.payments_succeeded'), color: CHART.ink },
              ...payKeys.map((code, i) => ({ key: `p_${code}`, name: code, color: palette[(i + 1) % palette.length]! })),
            ]
            : (['investment_projects_published', 'investment_opportunities_published', 'investment_interests'] as const).map((key, i) => ({ key, name: t(`analytics.metrics.${key}`), color: palette[i]! }));

  return (
    <ChartSection
      title={t('analytics.trend')}
      description={`${t('analytics.trendHint')} · ${t(`analytics.interval.${series.interval}`)}`}
      aside={(
        <Segmented
          label={t('analytics.trend')}
          value={active}
          onChange={setGroup}
          options={groups.map((value) => ({ value, label: t(`analytics.trendGroups.${value}`) }))}
        />
      )}
    >
      {active === 'money' ? (
        moneyKeys.length ? moneyKeys.map((code) => (
          <div key={code} className="mb-4">
            <p className="mb-2 text-[12.5px] font-medium text-ink-600">{code}</p>
            <TrendChart data={data} series={[{ key: `m_${code}`, name: code, color: CHART.brand }]} decimals />
          </div>
        )) : <p className="py-10 text-center text-[13px] text-ink-400">{t('analytics.emptyChart')}</p>
      ) : active === 'payments' ? (
        <>
          <TrendChart data={data} series={[{ key: 'payments_succeeded', name: t('analytics.metrics.payments_succeeded'), color: CHART.ink }]} />
          {payKeys.map((code) => (
            <div key={code} className="mt-4">
              <p className="mb-2 text-[12.5px] font-medium text-ink-600">{code}</p>
              <TrendChart data={data} series={[{ key: `p_${code}`, name: code, color: CHART.brand }]} decimals />
            </div>
          ))}
        </>
      ) : seriesKeys.length ? (
        <TrendChart data={data} series={seriesKeys} decimals={active === 'speed'} />
      ) : <p className="py-10 text-center text-[13px] text-ink-400">{t('analytics.emptyChart')}</p>}
    </ChartSection>
  );
}

function CompareChart({ metrics, previous }: { metrics: PeriodMetrics; previous: PeriodMetrics | null }) {
  const { t } = useTranslation();
  const demand = ['requests_submitted', 'genuine_requests', 'listings_published', 'office_contact_clicks', 'inquiries', 'service_requests'] as const;
  const conversion = [
    'deals', 'offices_verified', 'trials_started', 'subscriptions_activated', 'trial_conversions',
    ...(metrics.payments_succeeded !== undefined ? ['payments_succeeded'] as const : []),
    ...(metrics.investment_interests !== undefined ? ['investment_projects_published', 'investment_opportunities_published', 'investment_interests'] as const : []),
  ] as const;
  const rows = (keys: readonly string[]) => keys.map((key) => ({
    name: t(`analytics.metrics.${key}`),
    current: Number(metrics[key as keyof PeriodMetrics] ?? 0),
    previous: Number(previous?.[key as keyof PeriodMetrics] ?? 0),
  }));

  return (
    <>
      <ChartSection title={t('analytics.compareChart')} description={t('analytics.demand')}>
        <CompareBars data={rows(demand)} currentLabel={t('analytics.currentPeriod')} previousLabel={t('analytics.previousPeriod')} showPrevious={!!previous} />
      </ChartSection>
      <ChartSection title={t('analytics.compareChart')} description={t('analytics.conversion')}>
        <CompareBars data={rows(conversion)} currentLabel={t('analytics.currentPeriod')} previousLabel={t('analytics.previousPeriod')} showPrevious={!!previous} />
      </ChartSection>
    </>
  );
}

function CommissionChart({ current, previous }: { current: MoneyByCurrency; previous: MoneyByCurrency | null }) {
  const { t } = useTranslation();
  const currencies = [...new Set([...Object.keys(current), ...Object.keys(previous ?? {})])].sort();
  if (!currencies.length) return null;
  return (
    <>
      {currencies.map((code) => (
        <ChartSection key={code} title={t('analytics.commissionsChart')} description={code}>
          <GroupedBars
            data={[{ name: code, current: Number(current[code] ?? 0), previous: Number(previous?.[code] ?? 0) }]}
            keys={[
              { key: 'current', name: t('analytics.currentPeriod'), color: CHART.ink },
              ...(previous ? [{ key: 'previous', name: t('analytics.previousPeriod'), color: CHART.brand }] : []),
            ]}
          />
        </ChartSection>
      ))}
    </>
  );
}

function Pipeline({ metrics, previous }: { metrics: PeriodMetrics; previous: PeriodMetrics | null }) {
  const { t } = useTranslation();
  const data = (['offices_verified', 'trials_started', 'subscriptions_activated', 'trial_conversions'] as const).map((key) => ({
    name: t(`analytics.metrics.${key}`),
    current: metrics[key],
    previous: previous?.[key] ?? 0,
  }));
  return (
    <ChartSection title={t('analytics.pipeline')}>
      <CompareBars data={data} currentLabel={t('analytics.currentPeriod')} previousLabel={t('analytics.previousPeriod')} showPrevious={!!previous} />
    </ChartSection>
  );
}

function SpeedChart({ metrics, previous }: { metrics: PeriodMetrics; previous: PeriodMetrics | null }) {
  const { t } = useTranslation();
  const hours = (seconds: number | null | undefined) => seconds == null ? 0 : Math.round((seconds / 3600) * 10) / 10;
  const data = [
    { name: t('analytics.metrics.average_review_seconds'), current: hours(metrics.average_review_seconds), previous: hours(previous?.average_review_seconds) },
    { name: t('analytics.metrics.average_first_offer_seconds'), current: hours(metrics.average_first_offer_seconds), previous: hours(previous?.average_first_offer_seconds) },
  ];
  if (metrics.average_review_seconds === null && metrics.average_first_offer_seconds === null) return null;
  return (
    <ChartSection title={t('analytics.speedChart')}>
      <GroupedBars
        data={data}
        keys={[
          { key: 'current', name: t('analytics.currentPeriod'), color: CHART.ink },
          ...(previous ? [{ key: 'previous', name: t('analytics.previousPeriod'), color: CHART.brand }] : []),
        ]}
      />
    </ChartSection>
  );
}

function PeriodBar({ preset, onPreset, from, to, onFrom, onTo, issue, report }: {
  preset: Preset; onPreset: (v: Preset) => void;
  from: string; to: string; onFrom: (v: string) => void; onTo: (v: string) => void;
  issue: 'invalid' | 'tooLong' | null; report?: MetricsReport;
}) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex flex-col gap-3 border-b border-line bg-surface py-3', GUTTER)}>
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
        <p className="num flex flex-col gap-0.5 text-[12.5px] text-ink-500 sm:flex-row sm:flex-wrap sm:items-baseline sm:gap-x-2">
          <span>{t('analytics.range', { from: fmtPeriodDate(report.period.from), to: fmtPeriodDate(report.period.to) })}</span>
          <span className="hidden text-ink-300 sm:inline">·</span>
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

  const demand: { key: CountKey; icon: ReactNode }[] = [
    { key: 'requests_submitted', icon: <Inbox /> },
    { key: 'genuine_requests', icon: <ClipboardCheck /> },
    { key: 'listings_published', icon: <Building2 /> },
    { key: 'office_contact_clicks', icon: <Megaphone /> },
    { key: 'inquiries', icon: <Handshake /> },
    { key: 'service_requests', icon: <Timer /> },
  ];
  const conversion: { key: CountKey; icon: ReactNode }[] = [
    { key: 'deals', icon: <Handshake /> },
    { key: 'offices_verified', icon: <BadgeCheck /> },
    { key: 'trials_started', icon: <Clock /> },
    { key: 'subscriptions_activated', icon: <Wallet /> },
    { key: 'trial_conversions', icon: <BadgeCheck /> },
  ];

  return (
    <div className={cn(stale && 'opacity-60')}>
      <Targets report={report} />
      {seriesPending ? <Section><SectionHeader title={t('analytics.trend')} /><div className={cn('h-[300px]', GUTTER)} /></Section> : <TrendBlock series={series} />}
      <CompareChart metrics={m} previous={prev} />

      <MetricGroup title={t('analytics.demand')} items={demand} metrics={m} previous={prev} />
      <Section>
        <SectionHeader title={t('analytics.conversion')} />
        <div className={cn(RULED, 'border-t border-line')}>
          {conversion.map((item) => (
            <CountStat key={item.key} icon={item.icon} label={t(`analytics.metrics.${item.key}`)} value={m[item.key]} previous={prev?.[item.key]} />
          ))}
          <MoneyStat label={t('analytics.metrics.commissions_collected')} value={m.commissions_collected} previous={prev?.commissions_collected} />
        </div>
      </Section>

      <CommissionChart current={m.commissions_collected} previous={prev?.commissions_collected ?? null} />
      <Pipeline metrics={m} previous={prev} />
      <Rates metrics={m} previous={prev} />
      <Speed metrics={m} previous={prev} />
      <SpeedChart metrics={m} previous={prev} />
      <Funnel metrics={m} />

      {m.payments_succeeded !== undefined && (
        <Section>
          <SectionHeader title={t('analytics.payments')} />
          <div className={cn(RULED, 'border-t border-line sm:grid-cols-2 xl:grid-cols-3')}>
            <CountStat icon={<Wallet />} label={t('analytics.metrics.payments_succeeded')} value={m.payments_succeeded} previous={prev?.payments_succeeded} />
            {m.payments_collected && <MoneyStat label={t('analytics.metrics.payments_collected')} value={m.payments_collected} previous={prev?.payments_collected} />}
            {m.payments_by_purpose && Object.entries(m.payments_by_purpose).map(([purpose, n]) => (
              <CountStat key={purpose} icon={<Wallet />} label={t(`analytics.purposes.${purpose}`, { defaultValue: purpose })} value={n} previous={prev?.payments_by_purpose?.[purpose]} />
            ))}
          </div>
        </Section>
      )}
      {m.payments_by_purpose && (
        <ChartSection title={t('analytics.paymentsMix')}>
          <DonutChart
            data={Object.entries(m.payments_by_purpose).map(([purpose, n]) => ({ name: t(`analytics.purposes.${purpose}`, { defaultValue: purpose }), value: n }))}
            empty={t('analytics.emptyChart')}
          />
        </ChartSection>
      )}

      {m.investment_interests !== undefined && (
        <Section>
          <SectionHeader title={t('analytics.investment')} />
          <div className={cn(RULED, 'border-t border-line sm:grid-cols-3')}>
            <CountStat icon={<Building2 />} label={t('analytics.metrics.investment_projects_published')} value={m.investment_projects_published ?? 0} previous={prev?.investment_projects_published} />
            <CountStat icon={<Building2 />} label={t('analytics.metrics.investment_opportunities_published')} value={m.investment_opportunities_published ?? 0} previous={prev?.investment_opportunities_published} />
            <CountStat icon={<Users />} label={t('analytics.metrics.investment_interests')} value={m.investment_interests} previous={prev?.investment_interests} />
          </div>
        </Section>
      )}
    </div>
  );
}

function Targets({ report }: { report: MetricsReport }) {
  const { t } = useTranslation();
  const items = (['genuine_requests', 'subscribed_offices'] as const).map((key) => ({ key, ...report.targets[key] }));
  return (
    <Section>
      <SectionHeader title={t('analytics.targets')} description={t('analytics.targetsHint')} />
      <div className="grid border-t border-line lg:grid-cols-2">
        {items.map((item) => {
          const pct = item.target > 0 ? Math.min(1, item.achieved / item.target) : 0;
          const left = Math.max(0, item.target - item.achieved);
          return (
            <div key={item.key} className={cn('grid items-center gap-4 border-b border-line py-6 sm:grid-cols-[168px_1fr] lg:border-b-0 lg:border-e lg:last:border-e-0', GUTTER)}>
              <Gauge value={pct} label={t(`analytics.targetKeys.${item.key}`)} />
              <div>
                <p className="text-[13px] font-medium text-ink-700">{t(`analytics.targetKeys.${item.key}`)}</p>
                <p className="mt-0.5 text-[12.5px] text-ink-500">{t(`analytics.targetHints.${item.key}`)}</p>
                <div className="mt-4 flex items-end gap-2">
                  <span className="num text-[40px] font-semibold leading-none tracking-tight text-ink-950">{fmtNumber(item.achieved)}</span>
                  <span className="num pb-1 text-[15px] text-ink-400">/ {fmtNumber(item.target)}</span>
                </div>
                <p className="mt-2.5 text-[12.5px] text-ink-500">
                  {left === 0 ? t('analytics.reached') : t('analytics.remaining', { n: fmtNumber(left) })}
                  <span className="mx-1.5 text-ink-300">·</span>
                  {t('analytics.ofTarget', { achieved: fmtNumber(item.achieved), target: fmtNumber(item.target) })}
                </p>
              </div>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

function MetricGroup({ title, items, metrics, previous }: {
  title: string; items: { key: CountKey; icon: ReactNode }[]; metrics: PeriodMetrics; previous: PeriodMetrics | null;
}) {
  const { t } = useTranslation();
  return (
    <Section>
      <SectionHeader title={title} />
      <div className={cn(RULED, 'border-t border-line')}>
        {items.map((item) => (
          <CountStat
            key={item.key}
            icon={item.icon}
            label={t(`analytics.metrics.${item.key}`)}
            value={metrics[item.key]}
            previous={previous?.[item.key]}
          />
        ))}
      </div>
    </Section>
  );
}

function CountStat({ icon, label, value, previous }: { icon: ReactNode; label: string; value: number; previous?: number | null }) {
  return (
    <div className={cn(CELL, 'flex min-w-0 flex-col justify-center py-5', GUTTER)}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
        <span className="text-ink-400 [&_svg]:size-3.5">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-x-3 gap-y-1">
        <div className="num truncate text-[28px] font-semibold leading-tight tracking-tight text-ink-950">{fmtNumber(value)}</div>
        <Delta current={value} previous={previous} />
      </div>
    </div>
  );
}

function MoneyStat({ label, value, previous }: { label: string; value: MoneyByCurrency; previous?: MoneyByCurrency | null }) {
  const { t } = useTranslation();
  const currencies = [...new Set([...Object.keys(value), ...Object.keys(previous ?? {})])].sort();
  return (
    <div className={cn(CELL, 'flex min-w-0 flex-col justify-center py-5', GUTTER)}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
        <span className="text-ink-400 [&_svg]:size-3.5"><Wallet /></span>
        <span className="truncate">{label}</span>
      </div>
      {currencies.length === 0 ? (
        <div className="num mt-1.5 text-[28px] font-semibold leading-tight tracking-tight text-ink-950">—</div>
      ) : (
        <ul className="mt-2 space-y-1.5">
          {currencies.map((code) => {
            const current = Number(value[code] ?? 0);
            const before = previous?.[code] !== undefined ? Number(previous[code]) : previous ? 0 : undefined;
            return (
              <li key={code} className="flex items-baseline justify-between gap-3">
                <span className="num text-[20px] font-semibold tracking-tight text-ink-950">{fmtAmount(value[code] ?? '0', code)}</span>
                <Delta current={current} previous={before} />
              </li>
            );
          })}
        </ul>
      )}
      {previous && currencies.length > 0 && <p className="mt-1 text-[11.5px] text-ink-400">{t('analytics.vsPrevious')}</p>}
    </div>
  );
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
    <Section>
      <SectionHeader title={t('analytics.rates')} />
      <div className="grid border-t border-line sm:grid-cols-2 xl:grid-cols-4">
        {rows.map((row) => (
          <div key={row.key} className={cn(CELL, 'py-5', GUTTER)}>
            <p className="text-[12.5px] text-ink-500">{t(`analytics.rateKeys.${row.key}`)}</p>
            <div className="mt-1.5 flex items-end justify-between gap-3">
              <div className="num text-[28px] font-semibold leading-tight tracking-tight text-ink-950">
                {row.current === null ? '—' : row.raw ? fmtNumber(Math.round(row.current * 10) / 10) : fmtPercent(row.current)}
              </div>
              {row.current !== null && row.before !== null && <Delta current={row.current} previous={row.before} />}
            </div>
            <div className="mt-3 flex h-1.5 overflow-hidden rounded-full bg-ink-100">
              <div className="h-full rounded-full bg-ink-800" style={{ width: `${Math.min(100, ((row.current ?? 0) / (row.raw ? 10 : 1)) * 100)}%` }} />
            </div>
            <p className="mt-2 text-[12px] text-ink-400">{t(`analytics.rateKeys.${row.key}Hint`)}</p>
          </div>
        ))}
      </div>
    </Section>
  );
}

function Speed({ metrics, previous }: { metrics: PeriodMetrics; previous: PeriodMetrics | null }) {
  const { t } = useTranslation();
  return (
    <Section>
      <SectionHeader title={t('analytics.speed')} />
      <div className="grid border-t border-line sm:grid-cols-2">
        <DurationStat label={t('analytics.metrics.average_review_seconds')} value={metrics.average_review_seconds} previous={previous?.average_review_seconds} />
        <DurationStat label={t('analytics.metrics.average_first_offer_seconds')} value={metrics.average_first_offer_seconds} previous={previous?.average_first_offer_seconds} />
      </div>
    </Section>
  );
}

function DurationStat({ label, value, previous }: { label: string; value: number | null; previous?: number | null }) {
  const { t } = useTranslation();
  return (
    <div className={cn(CELL, 'py-5', GUTTER)}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
        <Clock className="size-3.5 text-ink-400" aria-hidden />
        <span>{label}</span>
      </div>
      <div className="mt-1.5 flex flex-wrap items-end justify-between gap-3">
        <div className="num text-[28px] font-semibold leading-tight tracking-tight text-ink-950">{formatDuration(value, t)}</div>
        {value !== null && <Delta current={value} previous={previous ?? undefined} invert />}
      </div>
    </div>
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

function Funnel({ metrics }: { metrics: PeriodMetrics }) {
  const { t } = useTranslation();
  const paths = useMemo(() => ([
    {
      key: 'requests',
      steps: [
        { key: 'requests_submitted', value: metrics.requests_submitted },
        { key: 'genuine_requests', value: metrics.genuine_requests },
      ],
    },
    {
      key: 'deals',
      steps: [
        { key: 'inquiries', value: metrics.inquiries },
        { key: 'deals', value: metrics.deals },
      ],
    },
  ]), [metrics]);
  return (
    <Section>
      <SectionHeader title={t('analytics.funnel')} description={t('analytics.funnelHint')} />
      <div className="grid border-t border-line lg:grid-cols-2">
        {paths.map((path) => {
          const max = Math.max(...path.steps.map((s) => s.value), 1);
          return (
            <div key={path.key} className={cn(CELL, 'py-5 lg:border-e lg:last:border-e-0', GUTTER)}>
              <p className="mb-3 text-[13px] font-medium text-ink-800">{t(`analytics.funnelPaths.${path.key}`)}</p>
              <ol className="space-y-3">
                {path.steps.map((step, i) => {
                  const prev = i === 0 ? null : path.steps[i - 1]!.value;
                  const stepRate = prev !== null ? ratio(step.value, prev) : null;
                  return (
                    <li key={step.key} className="grid grid-cols-[minmax(0,8rem)_1fr_auto] items-center gap-3">
                      <span className="truncate text-[13px] text-ink-700">{t(`analytics.metrics.${step.key}`)}</span>
                      <div className="flex h-8 overflow-hidden rounded-md bg-ink-100">
                        <div className="flex h-full min-w-10 items-center bg-ink-900 px-2.5 text-paper" style={{ width: `${Math.max(12, (step.value / max) * 100)}%` }}>
                          <span className="num text-[12.5px] font-semibold">{fmtNumber(step.value)}</span>
                        </div>
                      </div>
                      <span className="num w-12 text-end text-[12.5px] text-ink-500">{stepRate === null ? '—' : fmtPercent(stepRate, 0)}</span>
                    </li>
                  );
                })}
              </ol>
            </div>
          );
        })}
      </div>
    </Section>
  );
}

const SNAPSHOT: { key: string; icon: ReactNode; metrics: { key: OverviewMetric; icon: ReactNode }[] }[] = [
  { key: 'team', icon: <Shield />, metrics: [
    { key: 'staff_active', icon: <UserCheck /> }, { key: 'staff_suspended', icon: <PauseCircle /> }, { key: 'roles_total', icon: <Shield /> },
  ] },
  { key: 'customers', icon: <Users />, metrics: [
    { key: 'customers_active', icon: <UserCheck /> }, { key: 'customers_suspended', icon: <PauseCircle /> },
  ] },
  { key: 'offices', icon: <Building2 />, metrics: [
    { key: 'organizations_verified', icon: <BadgeCheck /> }, { key: 'organizations_suspended', icon: <PauseCircle /> },
    { key: 'organization_verifications_pending', icon: <ClipboardCheck /> },
  ] },
  { key: 'commerce', icon: <Wallet />, metrics: [
    { key: 'subscriptions_active', icon: <Wallet /> }, { key: 'promotions_active', icon: <Megaphone /> },
  ] },
];

function Snapshot({ metrics, showHeading }: { metrics: OverviewMetrics; showHeading: boolean }) {
  const { t } = useTranslation();
  const groups = SNAPSHOT
    .map((g) => ({ ...g, metrics: g.metrics.filter((m) => metrics[m.key] !== undefined) }))
    .filter((g) => g.metrics.length > 0);

  if (groups.length === 0) {
    return showHeading ? null : <Empty icon={<BarChart3 />} message={t('kpis.none')} description={t('kpis.noneHint')} />;
  }

  return (
    <div>
      {showHeading && (
        <Section>
          <SectionHeader title={t('analytics.snapshot')} description={t('analytics.snapshotHint')} />
        </Section>
      )}
      {groups.map((g) => (
        <Section key={g.key}>
          <SectionHeader icon={g.icon} title={t(`kpis.groups.${g.key}`)} aside={<GroupShare group={g.key} metrics={metrics} />} />
          <ShareTrack group={g.key} metrics={metrics} />
          <SnapshotDonut group={g.key} metrics={metrics} />
          <div className={cn(RULED, 'border-t border-line')}>
            {g.metrics.map((m) => (
              <div key={m.key} className={cn(CELL, 'flex min-w-0 flex-col justify-center py-6', GUTTER)}>
                <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
                  <span className="text-ink-400 [&_svg]:size-3.5">{m.icon}</span>
                  <span className="truncate">{t(`kpis.metrics.${m.key}`)}</span>
                </div>
                <div className="num mt-1.5 truncate text-[28px] font-semibold leading-tight tracking-tight text-ink-950">{fmtNumber(metrics[m.key]!)}</div>
              </div>
            ))}
          </div>
        </Section>
      ))}
    </div>
  );
}

function SnapshotDonut({ group, metrics }: { group: string; metrics: OverviewMetrics }) {
  const { t } = useTranslation();
  let data: { name: string; value: number }[] = [];
  if (group === 'team' && metrics.staff_active !== undefined && metrics.staff_suspended !== undefined) {
    data = [
      { name: t('kpis.metrics.staff_active'), value: metrics.staff_active },
      { name: t('kpis.metrics.staff_suspended'), value: metrics.staff_suspended },
    ];
  }
  if (group === 'customers' && metrics.customers_active !== undefined && metrics.customers_suspended !== undefined) {
    data = [
      { name: t('kpis.metrics.customers_active'), value: metrics.customers_active },
      { name: t('kpis.metrics.customers_suspended'), value: metrics.customers_suspended },
    ];
  }
  if (group === 'offices' && metrics.organizations_verified !== undefined && metrics.organizations_suspended !== undefined) {
    data = [
      { name: t('kpis.metrics.organizations_verified'), value: metrics.organizations_verified },
      { name: t('kpis.metrics.organizations_suspended'), value: metrics.organizations_suspended },
    ];
    if (metrics.organization_verifications_pending !== undefined) {
      data.push({ name: t('kpis.metrics.organization_verifications_pending'), value: metrics.organization_verifications_pending });
    }
  }
  if (group === 'commerce' && (metrics.subscriptions_active !== undefined || metrics.promotions_active !== undefined)) {
    data = [
      ...(metrics.subscriptions_active !== undefined ? [{ name: t('kpis.metrics.subscriptions_active'), value: metrics.subscriptions_active }] : []),
      ...(metrics.promotions_active !== undefined ? [{ name: t('kpis.metrics.promotions_active'), value: metrics.promotions_active }] : []),
    ];
  }
  if (data.length < 2) return null;
  return (
    <div className={cn('chart border-t border-line py-4', GUTTER)} dir="ltr">
      <DonutChart data={data} empty={t('analytics.emptyChart')} />
    </div>
  );
}

function GroupShare({ group, metrics }: { group: string; metrics: OverviewMetrics }) {
  const { t } = useTranslation();
  if (group === 'team' && metrics.staff_active !== undefined && metrics.staff_suspended !== undefined) {
    const total = metrics.staff_active + metrics.staff_suspended;
    return total > 0 ? <span className="num text-xs text-ink-500">{fmtPercent(metrics.staff_active / total, 0)}</span> : null;
  }
  if (group === 'customers' && metrics.customers_active !== undefined && metrics.customers_suspended !== undefined) {
    const total = metrics.customers_active + metrics.customers_suspended;
    return total > 0 ? <span className="num text-xs text-ink-500">{fmtPercent(metrics.customers_active / total, 1)}</span> : null;
  }
  if (group === 'offices' && metrics.organizations_verified !== undefined) {
    const pending = metrics.organization_verifications_pending;
    return pending ? <Badge tone="amber">{t('analytics.pendingShare', { n: fmtNumber(pending) })}</Badge> : null;
  }
  return null;
}

function ShareTrack({ group, metrics }: { group: string; metrics: OverviewMetrics }) {
  const { t } = useTranslation();
  let active: number | undefined;
  let suspended: number | undefined;
  if (group === 'team') { active = metrics.staff_active; suspended = metrics.staff_suspended; }
  if (group === 'customers') { active = metrics.customers_active; suspended = metrics.customers_suspended; }
  if (group === 'offices') { active = metrics.organizations_verified; suspended = metrics.organizations_suspended; }
  if (active === undefined || suspended === undefined) return null;
  const total = active + suspended;
  if (total === 0) return null;
  return (
    <div className={cn('pb-4', GUTTER)}>
      <div className="flex h-1.5 overflow-hidden rounded-full bg-ink-100">
        <div className="h-full bg-green-600" style={{ width: `${(active / total) * 100}%` }} />
        <div className="h-full bg-red-500" style={{ width: `${(suspended / total) * 100}%` }} />
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] text-ink-400">
        <span className="num">{t('analytics.shareActive', { n: fmtNumber(active) })}</span>
        <span className="num">{t('analytics.shareSuspended', { n: fmtNumber(suspended) })}</span>
      </div>
    </div>
  );
}

function MetricsSkeleton() {
  return (
    <div aria-busy>
      <Section className={cn(RULED, 'lg:grid-cols-2')}>
        {[0, 1].map((i) => (
          <div key={i} className={cn(CELL, 'space-y-3 py-6', GUTTER)}>
            <Skeleton className="h-3 w-36" /><Skeleton className="h-10 w-28" /><Skeleton className="h-2 w-full" />
          </div>
        ))}
      </Section>
      <Section className={cn(RULED, 'sm:grid-cols-2 xl:grid-cols-3')}>
        {[0, 1, 2, 3, 4, 5].map((i) => (
          <div key={i} className={cn(CELL, 'space-y-3 py-6', GUTTER)}><Skeleton className="h-3 w-32" /><Skeleton className="h-7 w-20" /></div>
        ))}
      </Section>
    </div>
  );
}

function SnapshotSkeleton() {
  return (
    <div aria-busy>
      {[0, 1].map((s) => (
        <Section key={s} className={cn(RULED, 'sm:grid-cols-2 xl:grid-cols-3')}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn(CELL, 'space-y-3 py-6', GUTTER)}><Skeleton className="h-3 w-32" /><Skeleton className="h-7 w-20" /></div>
          ))}
        </Section>
      ))}
    </div>
  );
}
