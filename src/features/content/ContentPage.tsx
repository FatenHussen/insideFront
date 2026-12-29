import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Megaphone } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { AppScreens } from './AppScreens';

export function ContentPage() {
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'screens') return <ScreensTab />;
  if (tab === 'campaigns' && id) return <CampaignDetail id={id} />;
  if (tab === 'campaigns') return <Campaigns />;
  if (tab === 'banners' && id) return <BannerDetail id={id} />;
  return <Banners />;
}

function contentTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'content.view') ? [
      { to: '/content', label: t('content.tabs.banners'), end: true },
      { to: '/content/screens', label: t('content.tabs.screens') },
    ] : []),
    ...(can(permissions, 'campaigns.view') ? [{ to: '/content/campaigns', label: t('content.tabs.campaigns') }] : []),
  ];
}

function ScreensTab() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return <AppScreens tabs={<TabLinks items={contentTabs(t, permissions)} />} />;
}

function Banners() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['banners', { page, status }],
    queryFn: () => api.content.banners({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Megaphone} title={t('nav.content')} subtitle={t('content.subtitle')} tabs={<TabLinks items={contentTabs(t, permissions)} />} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['inactive', 'scheduled', 'live', 'expired'].map((s) => ({ value: s, label: t(`content.bannerStatus.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/content/banners/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'title', header: t('content.cols.title'), cell: (r) => r.title_ar },
          { key: 'place', header: t('content.placement'), cell: (r) => r.placement },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{t(`content.bannerStatus.${r.status}`)}</Badge> },
          { key: 'end', header: t('content.endsAt'), cell: (r) => fmtDateTime(r.ends_at) },
        ]} />
    </>
  );
}

function BannerDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['banners', id], queryFn: () => api.content.banner(id) });
  const [del, setDel] = useState(false);
  const mut = useMutation({
    mutationFn: () => api.content.deleteBanner(id),
    onSuccess: () => { setDel(false); void qc.invalidateQueries({ queryKey: ['banners'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  return (
    <>
      <PageHeader title={row.title_ar} subtitle={row.placement}
        actions={can(permissions, 'content.manage') ? <Button size="sm" variant="danger" onClick={() => setDel(true)}>{t('ui.delete')}</Button> : undefined} />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.status')}>{t(`content.bannerStatus.${row.status}`)}</Prop>
        <Prop label={t('content.startsAt')}>{fmtDateTime(row.starts_at)}</Prop>
        <Prop label={t('content.endsAt')}>{fmtDateTime(row.ends_at)}</Prop>
        <Prop label={t('content.link')}>{row.link.url ?? row.link.screen ?? '—'}</Prop>
      </div>
      <ConfirmDialog open={del} onClose={() => setDel(false)} title={t('ui.delete')} danger
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={() => mut.mutate()} />
    </>
  );
}

function Campaigns() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['campaigns', page],
    queryFn: () => api.content.campaigns({ page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Megaphone} title={t('content.tabs.campaigns')} tabs={<TabLinks items={contentTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/content/campaigns/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'title', header: t('content.cols.title'), cell: (r) => r.title.ar },
          { key: 'cat', header: t('content.category'), cell: (r) => r.category },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'n', header: t('content.recipients'), cell: (r) => r.statistics.recipients },
        ]} />
    </>
  );
}

function CampaignDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['campaigns', id], queryFn: () => api.content.campaign(id) });
  const send = useMutation({
    mutationFn: () => api.content.sendCampaign(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['campaigns'] }); },
  });
  const cancel = useMutation({
    mutationFn: () => api.content.cancelCampaign(id),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['campaigns'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  return (
    <>
      <PageHeader title={row.title.ar} subtitle={row.status}
        actions={
          <>
            {row.status === 'draft' && can(permissions, 'campaigns.send') && <Button size="sm" loading={send.isPending} onClick={() => send.mutate()}>{t('content.send')}</Button>}
            {(row.status === 'draft' || row.status === 'scheduled') && can(permissions, 'campaigns.manage') && (
              <Button size="sm" variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>{t('content.cancel')}</Button>
            )}
          </>
        } />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('content.category')}>{row.category}</Prop>
        <Prop label={t('content.recipients')}>{row.statistics.recipients}</Prop>
        <Prop label={t('content.body')}>{row.body.ar}</Prop>
      </div>
    </>
  );
}
