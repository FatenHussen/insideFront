import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Home } from 'lucide-react';
import { api } from '@/api';
import type { ListingSettings as ListingSettingsValues } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function ListingsPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'tasks') return <ContactTasks />;
  if (splat === 'settings') return <ListingSettings />;
  if (splat) return <ListingDetail id={splat} />;
  return <ListingIndex />;
}

function ListingIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [visibility, setVisibility] = useState('');
  const q = useQuery({
    queryKey: ['listings', { page, perPage, search, status, visibility }],
    queryFn: () => api.moderation.listings({
      page, per_page: perPage,
      search: search.trim().length >= 2 ? search.trim() : undefined,
      status: status || undefined,
      visibility: visibility || undefined,
    }),
    placeholderData: keepPreviousData,
  });

  return (
    <>
      <PageHeader icon={Home} title={t('nav.listings')} subtitle={t('moderation.subtitle')}
        tabs={<TabLinks items={[
          { to: '/listings', label: t('moderation.tabs.list') },
          ...(can(permissions, 'listings.follow_up') ? [{ to: '/listings/tasks', label: t('moderation.tabs.tasks') }] : []),
          ...(can(permissions, 'listings.view') ? [{ to: '/listings/settings', label: t('moderation.tabs.settings') }] : []),
        ]} />} />
      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t('moderation.search')} />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['draft', 'pending_review', 'published', 'rejected', 'changes_requested'].map((s) => ({ value: s, label: t(`moderation.status.${s}`) }))} />
        <FilterSelect label={t('moderation.visibility')} value={visibility} onChange={(v) => { setVisibility(v); setPage(1); }}
          options={['public', 'hidden', 'archived'].map((s) => ({ value: s, label: t(`moderation.vis.${s}`) }))} />
        <select aria-label={t('moderation.perPage')} className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px]"
          value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}>
          {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/listings/${r.id}`)}
        empty={t('ui.noResults')} emptyIcon={<Home />}
        columns={[
          { key: 'ref', header: t('moderation.cols.reference'), cell: (r) => <span className="num font-medium">{r.reference}</span> },
          { key: 'title', header: t('moderation.cols.title'), cell: (r) => r.title ?? '—' },
          { key: 'price', header: t('moderation.cols.price'), cell: (r) => r.price ? fmtAmount(r.price.amount, r.price.currency) : '—' },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{t(`moderation.status.${r.status}`, { defaultValue: r.status })}</Badge> },
          { key: 'vis', header: t('moderation.visibility'), cell: (r) => r.is_public ? t('moderation.vis.public') : (r.hidden_reasons.join(', ') || t('moderation.vis.hidden')) },
        ]} />
    </>
  );
}

function ListingDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['listings', id], queryFn: () => api.moderation.listing(id) });
  const [action, setAction] = useState<'hide' | 'unhide' | null>(null);
  const mut = useMutation({
    mutationFn: (reason: string) => action === 'hide' ? api.moderation.hide(id, reason) : api.moderation.unhide(id, reason),
    onSuccess: () => { setAction(null); void qc.invalidateQueries({ queryKey: ['listings'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const listing = q.data;
  return (
    <>
      <PageHeader title={listing.reference} subtitle={listing.title ?? undefined}
        actions={can(permissions, 'listings.manage') && (
          <>
            <Button size="sm" variant="danger" onClick={() => setAction('hide')}>{t('moderation.hide')}</Button>
            <Button size="sm" variant="secondary" onClick={() => setAction('unhide')}>{t('moderation.unhide')}</Button>
          </>
        )} />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.status')}>{listing.status}</Prop>
        <Prop label={t('moderation.cols.price')}>{listing.price ? fmtAmount(listing.price.amount, listing.price.currency) : '—'}</Prop>
        <Prop label={t('moderation.publisher')}>{listing.publisher_type}</Prop>
        <Prop label={t('ui.updatedAt')}>{fmtDateTime(listing.updated_at)}</Prop>
      </div>
      <div className={cn('pb-8', GUTTER)}>
        <Link to="/listings" className="text-[13px] text-brand-700 hover:underline">{t('common.back')}</Link>
      </div>
      <ConfirmDialog open={!!action} onClose={() => setAction(null)} title={action === 'hide' ? t('moderation.hide') : t('moderation.unhide')}
        reason="required" confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error}
        onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}

function ContactTasks() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['listings', 'tasks', page], queryFn: () => api.moderation.contactTasks({ page, status: 'open' }) });
  const [task, setTask] = useState<string | null>(null);
  const mut = useMutation({
    mutationFn: (note: string) => api.moderation.resolveContactTask(task!, note),
    onSuccess: () => { setTask(null); void qc.invalidateQueries({ queryKey: ['listings', 'tasks'] }); },
  });
  return (
    <>
      <PageHeader icon={Home} title={t('moderation.tabs.tasks')}
        tabs={<TabLinks items={[{ to: '/listings', label: t('moderation.tabs.list') }, { to: '/listings/tasks', label: t('moderation.tabs.tasks') }]} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'ref', header: t('moderation.cols.reference'), cell: (r) => r.listing.reference },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.created_at) },
          { key: 'act', header: t('ui.actions'), cell: (r) => <Button size="sm" onClick={() => setTask(r.id)}>{t('moderation.resolve')}</Button> },
        ]} />
      <ConfirmDialog open={!!task} onClose={() => setTask(null)} title={t('moderation.resolve')} reason="required" reasonField="note"
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(note) => note && mut.mutate(note)} />
    </>
  );
}

function ListingSettings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'listings.settings.manage');
  const q = useQuery({ queryKey: ['listings', 'settings'], queryFn: api.moderation.settings });
  const [form, setForm] = useState<ListingSettingsValues | null>(null);
  const values = form ?? q.data;
  const save = useMutation({
    mutationFn: () => api.moderation.updateSettings(values!),
    onSuccess: () => { setForm(null); void qc.invalidateQueries({ queryKey: ['listings', 'settings'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError || !values) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <>
      <PageHeader icon={Home} title={t('moderation.tabs.settings')}
        tabs={<TabLinks items={[{ to: '/listings', label: t('moderation.tabs.list') }, { to: '/listings/settings', label: t('moderation.tabs.settings') }]} />} />
      <form className={cn('max-w-lg space-y-4 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {(['availability_interval_days', 'availability_response_days', 'featured_duration_days'] as const).map((key) => (
          <label key={key} className="block space-y-1.5">
            <span className="text-[13px] font-medium">{t(`moderation.settings.${key}`)}</span>
            <input type="number" className="block w-full rounded-lg border border-line-strong px-3 py-2" disabled={!canManage}
              value={values[key]} onChange={(e) => setForm({ ...values, [key]: Number(e.target.value) })} />
          </label>
        ))}
        {canManage && <Button type="submit" loading={save.isPending}>{t('common.save')}</Button>}
      </form>
    </>
  );
}
