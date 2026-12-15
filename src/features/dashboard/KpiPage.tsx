import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BadgeCheck, BarChart3, Building2, ClipboardCheck, Megaphone, PauseCircle, Shield, UserCheck, Users, Wallet } from 'lucide-react';
import { api } from '@/api';
import type { OverviewMetric, OverviewMetrics } from '@/domain/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { Empty, ErrorState, Skeleton } from '@/components/ui/States';
import { fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

/** Grid whose 1px gaps draw the dividers between its cells (cells must be bg-surface). */
const RULED = 'grid gap-px bg-line [&>*]:bg-surface';

/** GET /dashboard/overview counters, grouped for reading. Icons per metric. */
const GROUPS: { key: string; icon: ReactNode; metrics: { key: OverviewMetric; icon: ReactNode }[] }[] = [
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

/**
 * Home counters. Each one is present only if the staff member may read its data:
 * a missing key means "no permission", never zero, so it gets no card at all.
 */
export function KpiPage() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['dashboard', 'overview'], queryFn: api.dashboard.overview, refetchInterval: 60_000 });

  return (
    <>
      <PageHeader icon={BarChart3} title={t('kpis.title')} subtitle={t('kpis.subtitle')} />
      {q.isPending ? <OverviewSkeleton /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : <Overview metrics={q.data} />}
    </>
  );
}

function Overview({ metrics }: { metrics: OverviewMetrics }) {
  const { t } = useTranslation();
  const groups = GROUPS
    .map((g) => ({ ...g, metrics: g.metrics.filter((m) => metrics[m.key] !== undefined) }))
    .filter((g) => g.metrics.length > 0);

  if (groups.length === 0) return <Empty icon={<BarChart3 />} message={t('kpis.none')} description={t('kpis.noneHint')} />;

  return (
    <div>
      {groups.map((g) => (
        <Section key={g.key}>
          <SectionHeader icon={g.icon} title={t(`kpis.groups.${g.key}`)} />
          <div className={cn(RULED, 'border-t border-line sm:grid-cols-2 xl:grid-cols-3')}>
            {g.metrics.map((m) => <Stat key={m.key} icon={m.icon} label={t(`kpis.metrics.${m.key}`)} value={metrics[m.key]!} />)}
          </div>
        </Section>
      ))}
    </div>
  );
}

function Stat({ icon, label, value }: { icon: ReactNode; label: string; value: number }) {
  return (
    <div className={cn('flex min-w-0 flex-col justify-center py-6', GUTTER)}>
      <div className="flex items-center gap-1.5 text-[12.5px] text-ink-500">
        <span className="text-ink-400 [&_svg]:size-3.5">{icon}</span>
        <span className="truncate">{label}</span>
      </div>
      <div className="num mt-1.5 truncate text-[28px] font-semibold leading-tight tracking-tight text-ink-950">{fmtNumber(value)}</div>
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div aria-busy>
      {[0, 1].map((s) => (
        <Section key={s} className={cn(RULED, 'sm:grid-cols-2 xl:grid-cols-3')}>
          {[0, 1, 2].map((i) => (
            <div key={i} className={cn('space-y-3 py-6', GUTTER)}><Skeleton className="h-3 w-32" /><Skeleton className="h-7 w-20" /></div>
          ))}
        </Section>
      ))}
    </div>
  );
}
