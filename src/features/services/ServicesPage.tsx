import { useState } from 'react';
import { Navigate, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Sparkles } from 'lucide-react';
import { api } from '@/api';
import type { ServiceStatus } from '@/api/modules/services';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { StageTrack } from '@/components/ui/StageTrack';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { AssignDialog } from '@/features/shared/AssignDialog';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { ServiceTypes } from './ServiceTypes';

const viewsQueue = (permissions: readonly string[]) => can(permissions, 'service_requests.view') || can(permissions, 'service_requests.view_all');

export function ServicesPage() {
  const splat = useParams()['*'] ?? '';
  const permissions = usePermissions();
  if (splat === 'catalog') return <Catalog />;
  if (splat) return <ServiceDetail id={splat} />;
  // A catalog manager without the queue permissions lands on the service types.
  if (!viewsQueue(permissions) && can(permissions, 'service_catalog.manage')) return <Navigate to="/services/catalog" replace />;
  return <Queue />;
}

function Queue() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['services', { page, status }],
    queryFn: () => api.services.list({ page, status: (status || undefined) as ServiceStatus | undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Sparkles} title={t('nav.services')} subtitle={t('services.subtitle')}
        tabs={<TabLinks items={[
          { to: '/services', label: t('services.tabs.queue') },
          ...(can(permissions, 'service_catalog.manage') || can(permissions, 'service_requests.view') ? [{ to: '/services/catalog', label: t('services.tabs.catalog') }] : []),
        ]} />} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['new', 'contacted', 'scheduled', 'executed', 'cancelled'].map((s) => ({ value: s, label: t(`services.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/services/${r.id}`)} empty={t('ui.noResults')} emptyIcon={<Sparkles />}
        columns={[
          { key: 'ref', header: t('services.cols.reference'), cell: (r) => <span className="num font-medium">{r.reference}</span> },
          { key: 'type', header: t('services.cols.type'), cell: (r) => i18n.language === 'en' ? r.service_type.name_en : r.service_type.name_ar },
          { key: 'who', header: t('services.cols.requester'), cell: (r) => <PersonName name={r.requester.display_name} role="customer" phoneMasked={r.requester.phone_masked} /> },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge dot tone={STATUS_TONE[r.status]}>{i18n.language === 'en' ? r.status_label_en : r.status_label_ar}</Badge> },
          { key: 'asg', header: t('ui.assignTo'), cell: (r) => r.assigned_staff?.full_name ?? t('ui.unassigned') },
        ]} />
    </>
  );
}

const STATUS_TONE: Record<ServiceStatus, Tone> = { new: 'sky', contacted: 'amber', scheduled: 'amber', executed: 'green', cancelled: 'neutral' };

function ServiceDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['services', id], queryFn: () => api.services.get(id) });
  const [assign, setAssign] = useState(false);
  const [next, setNext] = useState<ServiceStatus | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['services'] }); };
  const claim = useMutation({ mutationFn: () => api.services.claim(id), onSuccess: refresh });
  const assignMut = useMutation({ mutationFn: (staffId: string) => api.services.assign(id, staffId), onSuccess: () => { setAssign(false); refresh(); } });
  const statusMut = useMutation({
    mutationFn: (input: { status: Exclude<ServiceStatus, 'new'>; note?: string; scheduled_at?: string }) => api.services.setStatus(id, input),
    onSuccess: () => { setNext(null); refresh(); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  return (
    <>
      <PageHeader back="/services" title={row.reference} meta={<Badge dot tone={STATUS_TONE[row.status]}>{i18n.language === 'en' ? row.status_label_en : row.status_label_ar}</Badge>} subtitle={i18n.language === 'en' ? row.service_type.name_en : row.service_type.name_ar}
        actions={
          <>
            {can(permissions, 'service_requests.update') && !row.assigned_staff && <Button size="sm" loading={claim.isPending} onClick={() => claim.mutate()}>{t('services.claim')}</Button>}
            {can(permissions, 'service_requests.assign') && <Button size="sm" variant="secondary" onClick={() => setAssign(true)}>{t('ui.assign')}</Button>}
            {row.allowed_transitions.map((s) => (
              <Button key={s} size="sm" variant={s === 'cancelled' ? 'danger' : 'primary'} onClick={() => setNext(s)}>{t(`services.status.${s}`)}</Button>
            ))}
          </>
        } />
      <StageTrack label={t('ui.status')} current={row.status}
        steps={(['new', 'contacted', 'scheduled', 'executed'] as const).map((key) => ({ key, label: t(`services.status.${key}`) }))} />
      <dl className={cn('grid gap-x-10 py-6 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.assignTo')}>{row.assigned_staff?.full_name ?? t('ui.unassigned')}</Prop>
        <Prop label={t('services.cols.requester')}><PersonName name={row.requester.display_name} role="customer" /></Prop>
        <Prop label={t('services.phone')}><MaskedPhone masked={row.requester.phone_masked} onReveal={(purpose) => api.services.revealPhone(id, purpose)} /></Prop>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.created_at)}</Prop>
        {row.note && <Prop label={t('common.note')}>{row.note}</Prop>}
      </dl>
      <AssignDialog open={assign} onClose={() => setAssign(false)} eligible={['service_requests.view', 'service_requests.view_all']}
        currentId={row.assigned_staff?.id} loading={assignMut.isPending} error={assignMut.error} onAssign={(staffId) => assignMut.mutate(staffId)} />
      <ConfirmDialog open={!!next} onClose={() => setNext(null)} title={next ? t(`services.status.${next}`) : ''}
        reason={next === 'cancelled' ? 'required' : undefined} confirmLabel={t('common.confirm')} loading={statusMut.isPending} error={statusMut.error}
        onConfirm={(note) => next && next !== 'new' && statusMut.mutate({
          status: next, note, scheduled_at: next === 'scheduled' ? new Date(Date.now() + 86_400_000).toISOString() : undefined,
        })} />
    </>
  );
}

function Catalog() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return (
    <ServiceTypes tabs={<TabLinks items={[
      ...(viewsQueue(permissions) ? [{ to: '/services', label: t('services.tabs.queue'), end: true }] : []),
      { to: '/services/catalog', label: t('services.tabs.catalog') },
    ]} />} />
  );
}
