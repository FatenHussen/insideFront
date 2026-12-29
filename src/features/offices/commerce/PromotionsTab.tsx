import { useState } from 'react';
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
import { fmtDateTime } from '@/lib/format';

export function PromotionsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [source, setSource] = useState('');
  const [cancelId, setCancelId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['promotions', { page, source }],
    queryFn: () => api.commerce.promotions({ page, source: source || undefined }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: (reason: string) => api.commerce.cancelPromotion(cancelId!, reason),
    onSuccess: () => { setCancelId(null); void qc.invalidateQueries({ queryKey: ['promotions'] }); },
  });
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('commerce.source')} value={source} onChange={(v) => { setSource(v); setPage(1); }}
          options={[{ value: 'manual', label: t('commerce.sources.manual') }, { value: 'paid', label: t('commerce.sources.paid') }]} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'target', header: t('commerce.cols.target'), cell: (r) => `${r.target_type} · ${r.target_id.slice(0, 8)}` },
          { key: 'place', header: t('commerce.placement'), cell: (r) => r.placement },
          { key: 'src', header: t('commerce.source'), cell: (r) => t(`commerce.sources.${r.source}`) },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'end', header: t('commerce.endsAt'), cell: (r) => fmtDateTime(r.ends_at) },
          { key: 'act', header: t('ui.actions'), cell: (r) => (r.status === 'active' || r.status === 'scheduled') && can(permissions, 'promotions.activate_manually')
            ? <Button size="sm" variant="danger" onClick={() => setCancelId(r.id)}>{t('commerce.cancel')}</Button> : '—' },
        ]} />
      <ConfirmDialog open={!!cancelId} onClose={() => setCancelId(null)} title={t('commerce.cancel')} reason="required" danger
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}
