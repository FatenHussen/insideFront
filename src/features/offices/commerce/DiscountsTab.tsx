import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { fmtDateTime } from '@/lib/format';

export function DiscountsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [revokeId, setRevokeId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['discounts', page],
    queryFn: () => api.commerce.discounts({ page }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: () => api.commerce.revokeDiscount(revokeId!),
    onSuccess: () => { setRevokeId(null); void qc.invalidateQueries({ queryKey: ['discounts'] }); },
  });
  return (
    <>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'org', header: t('commerce.cols.organization'), cell: (r) => r.organization_id.slice(0, 8) },
          { key: 'type', header: t('commerce.discountType'), cell: (r) => r.discount_type === 'percentage' ? `${r.percentage}%` : `${r.amount} ${r.amount_currency}` },
          { key: 'uses', header: t('commerce.uses'), cell: (r) => `${r.used_count}/${r.max_uses}` },
          { key: 'until', header: t('commerce.validUntil'), cell: (r) => fmtDateTime(r.valid_until) },
          { key: 'ok', header: t('ui.status'), cell: (r) => <Badge tone={r.is_redeemable ? 'green' : 'neutral'}>{r.is_redeemable ? t('ui.active') : t('ui.inactive')}</Badge> },
          { key: 'act', header: t('ui.actions'), cell: (r) => r.is_redeemable && can(permissions, 'discounts.create')
            ? <Button size="sm" variant="danger" onClick={() => setRevokeId(r.id)}>{t('commerce.revoke')}</Button> : '—' },
        ]} />
      <ConfirmDialog open={!!revokeId} onClose={() => setRevokeId(null)} title={t('commerce.revoke')} danger
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={() => mut.mutate()} />
    </>
  );
}
