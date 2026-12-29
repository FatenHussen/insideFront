import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { TrendingUp } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function InvestmentPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'opportunities') return <Opportunities />;
  if (splat === 'reviews') return <Reviews />;
  if (splat === 'disclaimers') return <Disclaimers />;
  return <Projects />;
}

function investmentTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    { to: '/investment', label: t('investments.tabs.projects') },
    { to: '/investment/opportunities', label: t('investments.tabs.opportunities') },
    ...(can(permissions, 'investments.review') ? [{ to: '/investment/reviews', label: t('investments.tabs.reviews') }] : []),
    ...(can(permissions, 'investment_disclaimer.manage') ? [{ to: '/investment/disclaimers', label: t('investments.tabs.disclaimers') }] : []),
  ];
}

function Projects() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['investments', 'projects', page],
    queryFn: () => api.investments.projects({ page }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('nav.investment')} subtitle={t('investments.subtitle')} tabs={<TabLinks items={investmentTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'name', header: t('investments.cols.name'), cell: (r) => r.name },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'pct', header: t('investments.cols.completion'), cell: (r) => `${r.completion_percentage}%` },
          { key: 'at', header: t('investments.cols.published'), cell: (r) => r.published_at ? fmtDateTime(r.published_at) : '—' },
        ]} />
    </>
  );
}

function Opportunities() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['investments', 'opportunities', page],
    queryFn: () => api.investments.opportunities({ page }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.opportunities')} tabs={<TabLinks items={investmentTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'title', header: t('investments.cols.name'), cell: (r) => r.title },
          { key: 'kind', header: t('investments.cols.kind'), cell: (r) => r.kind },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'n', header: t('investments.cols.interests'), cell: (r) => r.interest_count ?? '—' },
        ]} />
    </>
  );
}

function Reviews() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['investments', 'reviews', page],
    queryFn: () => api.investments.reviews({ page }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.reviews')} tabs={<TabLinks items={investmentTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'sub', header: t('investments.cols.subject'), cell: (r) => `${r.subject_type} · ${r.subject_id.slice(0, 8)}` },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.submitted_at) },
        ]} />
    </>
  );
}

function Disclaimers() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['investments', 'disclaimers'], queryFn: api.investments.disclaimers });
  const [ar, setAr] = useState('');
  const [en, setEn] = useState('');
  const save = useMutation({
    mutationFn: () => api.investments.publishDisclaimer(ar, en),
    onSuccess: () => { setAr(''); setEn(''); void qc.invalidateQueries({ queryKey: ['investments', 'disclaimers'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.disclaimers')} tabs={<TabLinks items={investmentTabs(t, permissions)} />} />
      <ul className={cn('divide-y divide-line border-b border-line', GUTTER)}>
        {q.data.items.map((item) => (
          <li key={item.id} className="py-3 text-[13px]">
            <div className="font-medium">v{item.version_number} · {fmtDateTime(item.published_at)}</div>
            <p className="mt-1 text-ink-700">{item.body.ar}</p>
          </li>
        ))}
      </ul>
      {can(permissions, 'investment_disclaimer.manage') && (
        <form className={cn('max-w-xl space-y-3 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
          <Field label={t('investments.bodyAr')}><textarea className={inputClass} value={ar} onChange={(e) => setAr(e.target.value)} /></Field>
          <Field label={t('investments.bodyEn')}><textarea className={inputClass} value={en} onChange={(e) => setEn(e.target.value)} /></Field>
          <Button type="submit" loading={save.isPending} disabled={ar.trim().length < 3 || en.trim().length < 3}>{t('ui.publish')}</Button>
        </form>
      )}
    </>
  );
}
