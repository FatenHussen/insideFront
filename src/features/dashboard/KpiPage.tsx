import { useState, type ReactNode } from 'react';
import { useQuery, keepPreviousData } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  ArrowDownRight, ArrowUpRight, BarChart3, Building2, CheckCircle2, CircleDollarSign, FileCheck2, Gauge, Handshake,
  MessagesSquare, Target, Timer, TrendingUp, Wallet,
} from 'lucide-react';
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { api } from '@/api';
import type { KpiValue, Period } from '@/domain/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Tabs';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { ErrorState, Skeleton } from '@/components/ui/States';
import { fmtNumber, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/cn';

const PERIODS: Period[] = ['7d', '30d', '90d', 'since_launch'];

/** Grid whose 1px gaps draw the dividers between its cells (cells must be bg-surface). */
const RULED = 'grid gap-px bg-line [&>*]:bg-surface';

export function KpiPage() {
  const { t, i18n } = useTranslation();
  const [period, setPeriod] = useState<Period>('30d');
  const q = useQuery({ queryKey: ['kpis', period], queryFn: () => api.kpis.summary(period), placeholderData: keepPreviousData });
  const dateFmt = (d: string, long?: boolean) => new Date(d).toLocaleDateString(i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn',
    long ? { weekday: 'short', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });

  return (
    <>
      <PageHeader
        icon={BarChart3}
        title={t('kpis.title')}
        subtitle={t('kpis.subtitle')}
        actions={<Segmented value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ value: p, label: t(`kpis.periods.${p}`) }))} />}
      />

      {q.isPending ? <KpiSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <div className={cn('transition-opacity duration-200', q.isFetching && 'opacity-60')}>
          {/* The two business goals lead the page: they are why the dashboard exists. */}
          <Section className={cn(RULED, 'md:grid-cols-2')}>
            <Goal icon={<FileCheck2 />} label={t('kpis.goalRequests')} value={q.data.goals.realRequests.value} target={1000} />
            <Goal icon={<Building2 />} label={t('kpis.goalOffices')} value={q.data.goals.paidOffices.value} target={50} />
          </Section>

          <Section className={cn(RULED, 'xl:grid-cols-[minmax(0,2fr)_minmax(300px,1fr)]')}>
            <div className="flex min-w-0 flex-col">
              <SectionHeader icon={<TrendingUp />} title={t('kpis.seriesTitle')}
                aside={
                  <div className="text-end leading-tight">
                    <div className="num text-lg font-semibold tracking-tight text-ink-950">{fmtNumber(q.data.realRequestsSeries.reduce((s, p) => s + p.count, 0))}</div>
                    <div className="text-[11px] text-ink-500">{t('kpis.total')}</div>
                  </div>
                } />
              <div className="chart h-[300px] flex-1 px-2 pb-4 pt-3 text-brand-500 sm:px-4" dir="ltr">
                <ResponsiveContainer>
                  <AreaChart data={q.data.realRequestsSeries} margin={{ left: 4, right: 16, top: 8, bottom: 0 }}>
                    <defs>
                      <linearGradient id="kpi-area" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="currentColor" stopOpacity={0.2} />
                        <stop offset="100%" stopColor="currentColor" stopOpacity={0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid vertical={false} />
                    <XAxis dataKey="date" tickLine={false} axisLine={false} minTickGap={32} dy={6} tickFormatter={(d: string) => dateFmt(d)} />
                    <YAxis tickLine={false} axisLine={false} width={32} allowDecimals={false} />
                    <Tooltip content={(p) => <ChartTooltip active={p.active} payload={p.payload} label={p.label} format={(d) => dateFmt(d, true)} />} />
                    <Area type="monotone" dataKey="count" stroke="currentColor" strokeWidth={2} fill="url(#kpi-area)"
                      activeDot={{ r: 4.5, strokeWidth: 2, fill: 'currentColor' }} animationDuration={600} />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="flex min-w-0 flex-col">
              <SectionHeader icon={<Gauge />} title={t('kpis.speed')} />
              <div className={cn(RULED, 'flex-1 border-t border-line sm:grid-cols-3 xl:grid-cols-1')}>
                <Stat icon={<Timer />} label={t('kpis.reviewTime')} v={q.data.medianReviewMinutes} unit={t('kpis.minutes')} lowerIsBetter />
                <Stat icon={<MessagesSquare />} label={t('kpis.firstOffer')} v={q.data.medianFirstOfferHours} unit={t('kpis.hours')} lowerIsBetter />
                <Stat icon={<Target />} label={t('kpis.trialConv')} v={q.data.trialConversionRate} unit="%" />
              </div>
            </div>
          </Section>

          <Section>
            <SectionHeader icon={<Wallet />} title={t('kpis.revenue')} />
            <div className={cn(RULED, 'grid-cols-2 border-t border-line lg:grid-cols-5 [&>*:last-child]:col-span-2 lg:[&>*:last-child]:col-span-1')}>
              <Stat icon={<FileCheck2 />} label={t('kpis.published')} v={q.data.publishedListings} />
              <Stat icon={<MessagesSquare />} label={t('kpis.inquiries')} v={q.data.inquiries} />
              <Stat icon={<Handshake />} label={t('kpis.deals')} v={q.data.deals} />
              <Stat icon={<CircleDollarSign />} label={t('kpis.due')} v={q.data.commissionsDueUsd} money />
              <Stat icon={<CheckCircle2 />} label={t('kpis.collected')} v={q.data.commissionsCollectedUsd} money />
            </div>
          </Section>
        </div>
      )}
    </>
  );
}

function ChartTooltip({ active, payload, label, format }: {
  active?: boolean; payload?: ReadonlyArray<{ value?: unknown }>; label?: unknown; format: (d: string) => string;
}) {
  const point = payload?.[0];
  if (!active || !point) return null;
  return (
    <div className="rounded-lg border border-line bg-raised px-3 py-2 shadow-[var(--shadow-pop)]">
      <div className="text-[11px] text-ink-500">{format(String(label))}</div>
      <div className="num mt-0.5 flex items-center gap-1.5 text-sm font-semibold text-ink-950">
        <span className="size-2 rounded-full bg-brand-500" />{fmtNumber(Number(point.value))}
      </div>
    </div>
  );
}

function Goal({ icon, label, value, target }: { icon: ReactNode; label: string; value: number; target: number }) {
  const { t } = useTranslation();
  const pct = Math.min(100, Math.round((value / target) * 100));
  const reached = value >= target;
  return (
    <div className={cn('relative overflow-hidden py-7', GUTTER)}>
      <div aria-hidden className="pointer-events-none absolute -end-24 -top-24 size-64 rounded-full bg-brand-500/[0.06] blur-3xl" />
      <div className="relative flex items-center justify-between gap-3">
        <div className="flex items-center gap-2 text-[13px] font-medium text-ink-700">
          <span className="text-brand-600 [&_svg]:size-4">{icon}</span>{label}
        </div>
        <span className={cn('num rounded-full px-2.5 py-0.5 text-xs font-semibold', reached ? 'bg-green-50 text-green-700' : 'bg-brand-50 text-brand-700')}>
          {pct}% <span className="font-normal opacity-80">{t('kpis.ofTarget')}</span>
        </span>
      </div>
      <div className="num relative mt-4 flex items-baseline gap-2">
        <span className="text-[44px] font-semibold leading-none tracking-tight text-ink-950">{fmtNumber(value)}</span>
        <span className="text-base text-ink-400">/ {fmtNumber(target)}</span>
      </div>
      <div className="relative mt-6">
        <div className="h-1.5 overflow-hidden rounded-full bg-ink-100" role="progressbar" aria-valuenow={value} aria-valuemin={0} aria-valuemax={target} aria-label={label}>
          <div className="h-full rounded-full bg-brand-500 transition-[width] duration-700 ease-out" style={{ width: `${pct}%` }} />
        </div>
        <div className="num mt-2.5 flex justify-between text-xs text-ink-500">
          <span>{reached ? t('kpis.reached') : t('kpis.remaining', { n: fmtNumber(target - value) })}</span>
          <span>{t('kpis.target')} {fmtNumber(target)}</span>
        </div>
      </div>
    </div>
  );
}

function Stat({ icon, label, v, unit, money, lowerIsBetter }: { icon?: ReactNode; label: string; v: KpiValue; unit?: string; money?: boolean; lowerIsBetter?: boolean }) {
  const { t } = useTranslation();
  const delta = v.previous === 0 ? 0 : Math.round(((v.current - v.previous) / v.previous) * 100);
  const good = lowerIsBetter ? delta < 0 : delta > 0;
  const Arrow = delta >= 0 ? ArrowUpRight : ArrowDownRight;
  return (
    <div className={cn('flex min-w-0 flex-col justify-center py-5', GUTTER)}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
        {icon && <span className="text-ink-400 [&_svg]:size-3.5">{icon}</span>}
        <span className="truncate">{label}</span>
      </div>
      <div className="num mt-1.5 truncate text-[22px] font-semibold leading-tight tracking-tight text-ink-950 xl:text-2xl">
        {money ? fmtUsd(v.current) : fmtNumber(v.current)}
        {unit && <span className="ms-1 text-[13px] font-normal text-ink-500">{unit}</span>}
      </div>
      {delta !== 0 ? (
        <div className="num mt-2 flex items-center gap-1.5 text-xs" title={t('kpis.vsPrev')}>
          <span className={cn('inline-flex items-center gap-0.5 font-semibold', good ? 'text-green-700' : 'text-red-700')}>
            <Arrow className="size-3.5" />{Math.abs(delta)}%
          </span>
          <span className="truncate text-ink-400">{t('kpis.vsPrev')}</span>
        </div>
      ) : <div className="mt-2 h-[18px]" />}
    </div>
  );
}

function KpiSkeleton() {
  return (
    <div aria-busy>
      <Section className={cn(RULED, 'md:grid-cols-2')}>
        {[0, 1].map((i) => (
          <div key={i} className={cn('space-y-5 py-7', GUTTER)}>
            <Skeleton className="h-4 w-40" /><Skeleton className="h-11 w-36" /><Skeleton className="h-1.5 w-full rounded-full" />
          </div>
        ))}
      </Section>
      <Section className={cn(RULED, 'xl:grid-cols-[2fr_1fr]')}>
        <div className={cn('py-5', GUTTER)}><Skeleton className="h-4 w-48" /><Skeleton className="mt-6 h-64 w-full" /></div>
        <div className={cn('space-y-8 py-5', GUTTER)}>{[0, 1, 2].map((i) => <div key={i} className="space-y-2"><Skeleton className="h-3 w-32" /><Skeleton className="h-6 w-20" /></div>)}</div>
      </Section>
    </div>
  );
}
