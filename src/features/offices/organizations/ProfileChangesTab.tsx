import { useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { FilePen } from 'lucide-react';
import { api } from '@/api';
import type { ProfileChange } from '@/api/modules/offices';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar } from '@/components/ui/Filters';
import { Segmented } from '@/components/ui/Tabs';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { fmtDateTime } from '@/lib/format';

const STATUSES: ProfileChange['status'][] = ['pending', 'approved', 'rejected', 'superseded'];
const STATUS_TONE: Record<ProfileChange['status'], Tone> = { pending: 'amber', approved: 'green', rejected: 'red', superseded: 'neutral' };
const FIELDS = ['commercial_name', 'commercial_registration_number'] as const;

type Decision = 'approved' | 'rejected';

/**
 * §11.10: a verified office's new commercial name or registration number waits here until a
 * reviewer (organizations.review) approves or rejects it. Oldest first.
 */
export function ProfileChangesTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canViewOffice = can(usePermissions(), 'organizations.view');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<ProfileChange['status']>('pending');
  const [deciding, setDeciding] = useState<{ change: ProfileChange; decision: Decision } | null>(null);
  const q = useQuery({
    queryKey: ['profile-changes', { page, status }],
    queryFn: () => api.offices.profileChanges({ page, status }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: ({ change, decision, reason }: { change: ProfileChange; decision: Decision; reason?: string }) =>
      api.offices.decideProfileChange(change.organization.id, change.id, decision, reason),
    onSuccess: () => {
      setDeciding(null);
      void qc.invalidateQueries({ queryKey: ['profile-changes'] });
      void qc.invalidateQueries({ queryKey: ['organizations'] });
    },
  });
  const open = (change: ProfileChange, decision: Decision) => { mut.reset(); setDeciding({ change, decision }); };

  return (
    <>
      <FilterBar>
        <Segmented value={status} onChange={(s) => { setStatus(s); setPage(1); }} label={t('ui.status')}
          options={STATUSES.map((s) => ({ value: s, label: t(`organizations.profileChanges.status.${s}`) }))} />
        <p className="text-xs text-ink-500">{t('organizations.profileChanges.hint')}</p>
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')} emptyIcon={<FilePen />}
        columns={[
          {
            key: 'office', header: t('organizations.cols.name'), cell: (r) => canViewOffice
              ? <Link to={`/offices/organizations/${r.organization.id}`} className="font-medium text-ink-950 underline-offset-2 hover:underline">{r.organization.commercial_name}</Link>
              : <span className="font-medium text-ink-950">{r.organization.commercial_name}</span>,
          },
          { key: 'changes', header: t('organizations.profileChanges.changes'), cell: (r) => <ChangeSummary change={r} /> },
          { key: 'at', header: t('organizations.profileChanges.requestedAt'), cell: (r) => fmtDateTime(r.requested_at) },
          {
            key: 'status', header: t('ui.status'), cell: (r) => (
              <div className="space-y-1">
                <Badge tone={STATUS_TONE[r.status]}>{t(`organizations.profileChanges.status.${r.status}`)}</Badge>
                {r.decided_at && <p className="num text-xs text-ink-500">{fmtDateTime(r.decided_at)}</p>}
                {r.decision_reason && <p className="max-w-64 text-xs text-ink-500">{t('organizations.profileChanges.decisionReason')}: {r.decision_reason}</p>}
              </div>
            ),
          },
          ...(status === 'pending' ? [{
            key: 'act', header: t('ui.actions'), cell: (r: ProfileChange) => (
              <div className="flex gap-2">
                <Button size="sm" variant="primary" onClick={() => open(r, 'approved')}>{t('organizations.approve')}</Button>
                <Button size="sm" variant="danger" onClick={() => open(r, 'rejected')}>{t('organizations.reject')}</Button>
              </div>
            ),
          }] : []),
        ]} />
      <ConfirmDialog open={!!deciding} onClose={() => setDeciding(null)}
        title={deciding?.decision === 'rejected' ? t('organizations.profileChanges.reject') : t('organizations.profileChanges.approve')}
        description={deciding && (
          <div className="space-y-3">
            <p className="font-medium text-ink-950">{deciding.change.organization.commercial_name}</p>
            <ChangeSummary change={deciding.change} />
            <p>{deciding.decision === 'rejected' ? t('organizations.profileChanges.rejectHint') : t('organizations.profileChanges.approveHint')}</p>
          </div>
        )}
        reason={deciding?.decision === 'rejected' ? 'required' : 'optional'} danger={deciding?.decision === 'rejected'}
        confirmLabel={deciding?.decision === 'rejected' ? t('organizations.reject') : t('organizations.approve')}
        loading={mut.isPending} error={mut.error}
        onConfirm={(reason) => { if (deciding) mut.mutate({ ...deciding, reason }); }} />
    </>
  );
}

/** Each requested field as "current → requested" while pending, or the requested value once decided. */
function ChangeSummary({ change }: { change: ProfileChange }) {
  const { t, i18n } = useTranslation();
  const arrow = i18n.language === 'en' ? ' → ' : ' ← ';
  const empty = <span className="text-ink-400">{t('organizations.profileChanges.empty')}</span>;
  const current: Record<(typeof FIELDS)[number], string | null> = {
    commercial_name: change.organization.commercial_name,
    commercial_registration_number: change.organization.commercial_registration_number,
  };
  return (
    <ul className="space-y-1 text-[13px]">
      {FIELDS.filter((f) => f in change.changes).map((f) => (
        <li key={f}>
          <span className="text-ink-500">{t(`organizations.profileChanges.fields.${f}`)}: </span>
          {change.status === 'pending' && (
            <><bdi className="text-ink-500 line-through">{current[f] || empty}</bdi>{arrow}</>
          )}
          <bdi className="font-medium text-ink-950">{change.changes[f] || empty}</bdi>
        </li>
      ))}
    </ul>
  );
}
