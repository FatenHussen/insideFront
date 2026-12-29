import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { openBlob } from '@/lib/download';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function OrganizationsTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <OrganizationDetail id={id} />;
  return <OrganizationIndex />;
}

function OrganizationIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [verification, setVerification] = useState('');
  const q = useQuery({
    queryKey: ['organizations', { page, search, verification }],
    queryFn: () => api.offices.list({
      page,
      search: search.trim().length >= 2 ? search.trim() : undefined,
      verification_status: verification || undefined,
    }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        <FilterSelect label={t('organizations.verification')} value={verification} onChange={(v) => { setVerification(v); setPage(1); }}
          options={['draft', 'pending', 'verified', 'rejected', 'changes_requested'].map((s) => ({ value: s, label: t(`organizations.verificationStatus.${s}`, { defaultValue: s }) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/organizations/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'name', header: t('organizations.cols.name'), cell: (r) => r.commercial_name },
          { key: 'ver', header: t('organizations.verification'), cell: (r) => <Badge>{r.verification_status}</Badge> },
          { key: 'acc', header: t('organizations.account'), cell: (r) => r.account_status },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.created_at) },
        ]} />
    </>
  );
}

function OrganizationDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['organizations', id], queryFn: () => api.offices.get(id) });
  const [action, setAction] = useState<'suspend' | 'reactivate' | null>(null);
  const mut = useMutation({
    mutationFn: (reason: string) => action === 'suspend' ? api.offices.suspend(id, reason) : api.offices.reactivate(id, reason),
    onSuccess: () => { setAction(null); void qc.invalidateQueries({ queryKey: ['organizations'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const org = q.data.organization;
  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div>
          <h2 className="text-lg font-semibold text-ink-950">{org.commercial_name}</h2>
          <p className="text-[13px] text-ink-500">{org.verification_status} · {org.account_status}</p>
        </div>
        {can(permissions, 'organizations.manage') && (
          org.account_status === 'suspended'
            ? <Button size="sm" onClick={() => setAction('reactivate')}>{t('organizations.reactivate')}</Button>
            : <Button size="sm" variant="danger" onClick={() => setAction('suspend')}>{t('organizations.suspend')}</Button>
        )}
      </div>
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('organizations.address')}>{org.address ?? '—'}</Prop>
        <Prop label={t('organizations.whatsapp')}>{org.whatsapp_number ?? '—'}</Prop>
        <Prop label={t('organizations.capabilities')}>{q.data.capabilities.map((c) => `${c.type}: ${c.status}`).join(' · ') || '—'}</Prop>
      </div>
      {can(permissions, 'organizations.documents.view') && q.data.documents.length > 0 && (
        <ul className={cn('divide-y divide-line border-y border-line', GUTTER)}>
          {q.data.documents.map((d) => (
            <li key={d.id} className="flex items-center justify-between py-2.5 text-[13px]">
              <span>{d.document_type} · {d.original_name}</span>
              <Button size="sm" variant="secondary" onClick={() => void api.offices.document(d.id).then(openBlob)}>{t('ui.open')}</Button>
            </li>
          ))}
        </ul>
      )}
      <ConfirmDialog open={!!action} onClose={() => setAction(null)} title={action === 'suspend' ? t('organizations.suspend') : t('organizations.reactivate')}
        reason="required" danger={action === 'suspend'} confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error}
        onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}
