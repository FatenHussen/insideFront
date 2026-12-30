import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import i18n from '@/i18n';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { Badge, type Tone } from '@/components/ui/Badge';
import { GUTTER } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDate, localName } from '@/lib/format';
import { cn } from '@/lib/cn';

export const GATE = <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
export { isGated };

/** Section tabs: each one only for the permission its list route needs (§30). */
export function InvestmentHeader({ title, subtitle, actions, meta }: { title?: string; subtitle?: string; actions?: ReactNode; meta?: ReactNode }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const items = [
    ...(can(permissions, 'investments.view') ? [
      { to: '/investment/projects', label: t('investments.tabs.projects') },
      { to: '/investment/opportunities', label: t('investments.tabs.opportunities') },
    ] : []),
    ...(can(permissions, 'investments.review') ? [{ to: '/investment/reviews', label: t('investments.tabs.reviews') }] : []),
    ...(can(permissions, 'investment_interests.export') ? [{ to: '/investment/interests', label: t('investments.tabs.interests') }] : []),
    ...(can(permissions, 'investment_disclaimer.manage') ? [{ to: '/investment/disclaimers', label: t('investments.tabs.disclaimers') }] : []),
  ];
  return <PageHeader icon={TrendingUp} title={title ?? t('nav.investment')} subtitle={subtitle} actions={actions} meta={meta} tabs={<TabLinks items={items} />} />;
}

const statusTone: Record<string, Tone> = {
  draft: 'neutral', pending_review: 'amber', published: 'green', rejected: 'red', changes_requested: 'sky', approved: 'green', open: 'amber', decided: 'neutral',
};

export function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={statusTone[status] ?? 'neutral'} dot>{t(`investments.status.${status}`, { defaultValue: t(`investments.reviewStatus.${status}`, { defaultValue: status }) })}</Badge>;
}

export const nameOf = (n: { ar: string; en: string } | null | undefined) => (n ? (i18n.language === 'en' ? n.en || n.ar : n.ar || n.en) : null);

export const money = (m: { amount: string; currency: string } | null | undefined) => (m ? fmtAmount(m.amount, m.currency) : '—');

/** A date shown to its precision: day → full date, month → month year, quarter → "Q4 2028", year → 2028. */
export function fmtPrecise(date: string | null | undefined, precision?: string | null) {
  if (!date) return '—';
  const d = new Date(`${date.slice(0, 10)}T00:00:00Z`);
  const loc = i18n.language === 'en' ? 'en-US' : 'ar-SY-u-nu-latn';
  if (precision === 'year') return String(d.getUTCFullYear());
  if (precision === 'quarter') return i18n.t('investments.quarter', { q: Math.floor(d.getUTCMonth() / 3) + 1, y: d.getUTCFullYear() });
  if (precision === 'month') return new Intl.DateTimeFormat(loc, { month: 'long', year: 'numeric', timeZone: 'UTC' }).format(d);
  return fmtDate(date);
}

/** Active regions/neighborhoods from the public catalog, for the editors. */
export function useRegions() {
  return useQuery({ queryKey: ['catalog', 'regions'], queryFn: () => api.catalog.list('regions'), staleTime: 30 * 60_000 });
}
export function useNeighborhoods(regionId: string | null | undefined) {
  return useQuery({
    queryKey: ['catalog', 'neighborhoods', regionId],
    queryFn: () => api.catalog.list('neighborhoods', { regionId: regionId! }),
    enabled: !!regionId,
    staleTime: 30 * 60_000,
  });
}
export { localName };

/** A titled band with a gutter, for detail pages. */
export function Block({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('border-b border-line py-5', GUTTER, className)}>
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-[14.5px] font-semibold text-ink-950">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export const toDateInput = (iso: string | null | undefined) => (iso ? iso.slice(0, 10) : '');

export const durationLabel = (seconds: number | null | undefined) => {
  if (seconds === null || seconds === undefined) return '—';
  const h = Math.floor(seconds / 3600);
  const m = Math.round((seconds % 3600) / 60);
  return h ? `${h}h ${m}m` : `${m}m`;
};
