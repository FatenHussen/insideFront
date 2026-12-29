import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function SubscriptionsTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <SubscriptionDetail id={id} />;
  return <SubscriptionIndex />;
}

function SubscriptionIndex() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const q = useQuery({
    queryKey: ['subscriptions', { page, status }],
    queryFn: () => api.commerce.subscriptions({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['active', 'expired', 'cancelled', 'scheduled'].map((s) => ({ value: s, label: s }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/subscriptions/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'pkg', header: t('commerce.cols.package'), cell: (r) => i18n.language === 'en' ? r.package.name_en : r.package.name_ar },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'price', header: t('commerce.price'), cell: (r) => fmtAmount(r.price.amount, r.price.currency) },
          { key: 'end', header: t('commerce.endsAt'), cell: (r) => fmtDateTime(r.ends_at) },
        ]} />
    </>
  );
}

function SubscriptionDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['subscriptions', id], queryFn: () => api.commerce.subscription(id) });
  const [cancel, setCancel] = useState(false);
  const mut = useMutation({
    mutationFn: (reason: string) => api.commerce.cancelScheduledChange(id, reason),
    onSuccess: () => { setCancel(false); void qc.invalidateQueries({ queryKey: ['subscriptions'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const sub = q.data.subscription;
  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div>
          <h2 className="text-lg font-semibold">{q.data.organization?.commercial_name ?? sub.organization_id}</h2>
          <p className="text-[13px] text-ink-500">{i18n.language === 'en' ? sub.package.name_en : sub.package.name_ar}</p>
        </div>
        {sub.scheduled_change && can(permissions, 'subscriptions.activate_manually') && (
          <Button size="sm" variant="danger" onClick={() => setCancel(true)}>{t('commerce.cancelScheduled')}</Button>
        )}
      </div>
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.status')}>{sub.status}</Prop>
        <Prop label={t('commerce.price')}>{fmtAmount(sub.price.amount, sub.price.currency)}</Prop>
        <Prop label={t('commerce.endsAt')}>{fmtDateTime(sub.ends_at)}</Prop>
        {sub.scheduled_change && <Prop label={t('commerce.scheduled')}>{sub.scheduled_change.kind} · {fmtDateTime(sub.scheduled_change.effective_at)}</Prop>}
      </div>
      {mut.isError && isGated(mut.error) && <GatedNotice phase="D2" flag="INSIDE_FEATURE_SUBSCRIPTION_CHANGES" />}
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} title={t('commerce.cancelScheduled')} reason="required" danger
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}
