import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import type { VerificationDecisionValue } from '@/domain/types';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function CapabilitiesTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <CapabilityDetail id={id} />;
  return <CapabilityIndex />;
}

function CapabilityIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('pending');
  const q = useQuery({
    queryKey: ['capability-requests', { page, status }],
    queryFn: () => api.offices.capabilityRequests({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['pending', 'approved', 'rejected'].map((s) => ({ value: s, label: t(`organizations.capabilityStatus.${s}`, { defaultValue: s }) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/capabilities/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'org', header: t('organizations.cols.name'), cell: (r) => r.organization?.commercial_name ?? r.organization_id },
          { key: 'type', header: t('organizations.capability'), cell: (r) => r.capability_type },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{r.status}</Badge> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.submitted_at) },
        ]} />
    </>
  );
}

function CapabilityDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['capability-requests', id], queryFn: () => api.offices.capabilityRequest(id) });
  const [decision, setDecision] = useState<VerificationDecisionValue | null>(null);
  const mut = useMutation({
    mutationFn: (reason?: string) => api.offices.decideCapability(id, decision!, reason),
    onSuccess: () => { setDecision(null); void qc.invalidateQueries({ queryKey: ['capability-requests'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data.request;
  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div>
          <h2 className="text-lg font-semibold">{q.data.organization.commercial_name}</h2>
          <p className="text-[13px] text-ink-500">{row.capability_type} · {row.status}</p>
        </div>
        {row.status === 'pending' && (
          <div className="flex gap-2">
            <Button size="sm" onClick={() => setDecision('approved')}>{t('organizations.approve')}</Button>
            <Button size="sm" variant="danger" onClick={() => setDecision('rejected')}>{t('organizations.reject')}</Button>
          </div>
        )}
      </div>
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.submitted_at)}</Prop>
        <Prop label={t('organizations.submission')}>{row.submission_version}</Prop>
      </div>
      <ConfirmDialog open={!!decision} onClose={() => setDecision(null)} title={decision === 'approved' ? t('organizations.approve') : t('organizations.reject')}
        reason={decision === 'rejected' ? 'required' : 'optional'} danger={decision === 'rejected'}
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => mut.mutate(reason)} />
    </>
  );
}
