import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Info, UserCheck, UserRound, UserX } from 'lucide-react';
import { api } from '@/api';
import type { Customer } from '@/api/modules/team';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { Avatar } from '@/components/ui/Avatar';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, TextArea, errorFor } from '@/components/ui/Form';
import { ErrorState, Loading } from '@/components/ui/States';
import { Banner, Prop } from '@/components/ui/Section';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { fmtDate, fmtDateTime } from '@/lib/format';
import { Block, CustomerStatusBadge, TeamHeader } from './shared';

/* ---------------------------------------------------------------- List (§10.1) */

export function Customers() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<Customer['status'] | ''>('');
  // The API needs 2–100 characters; shorter text means no search.
  const term = search.trim().length >= 2 ? search.trim().slice(0, 100) : undefined;
  const q = useQuery({
    queryKey: ['customers', 'list', { page, term, status }],
    queryFn: () => api.team.customers({ page, search: term, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <TeamHeader />
      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} placeholder={t('team.customers.searchHint')} className="sm:w-80" />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={(['active', 'suspended', 'deletion_pending'] as const).map((s) => ({ value: s, label: t(`team.customers.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/team/customers/${r.id}`)}
        empty={t('ui.noResults')} emptyHint={t('ui.noResultsHint')} emptyIcon={<UserRound />}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => <span className="flex items-center gap-3"><Avatar name={r.display_name} /><PersonName name={r.display_name} role="customer" phoneMasked={r.phone_masked} /></span> },
          { key: 'email', header: t('team.cols.email'), className: 'hidden md:table-cell', cell: (r) => <span dir="ltr" className="text-ink-700">{r.email ?? '—'}</span> },
          { key: 'types', header: t('team.cols.accountTypes'), className: 'hidden lg:table-cell', cell: (r) => <AccountTypes types={r.requested_account_types} /> },
          { key: 'status', header: t('ui.status'), cell: (r) => <CustomerStatusBadge status={r.status} /> },
          { key: 'dev', header: t('team.cols.devices'), className: 'hidden lg:table-cell', cell: (r) => <span className="num">{r.active_devices ?? '—'}</span> },
          { key: 'at', header: t('team.cols.created'), className: 'hidden md:table-cell', cell: (r) => <span className="text-ink-500">{fmtDate(r.created_at)}</span> },
        ]} />
    </>
  );
}

function AccountTypes({ types }: { types: string[] }) {
  const { t } = useTranslation();
  if (!types.length) return <span className="text-ink-400">—</span>;
  return <div className="flex flex-wrap gap-1">{types.map((x) => <Badge key={x}>{t(`team.customers.accountTypes.${x}`, { defaultValue: x })}</Badge>)}</div>;
}

/* ---------------------------------------------------------------- Detail (§10.2–§10.4) */

export function CustomerDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['customers', 'one', id], queryFn: () => api.team.customer(id) });
  const [dialog, setDialog] = useState<'suspend' | 'reactivate' | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const c = q.data;
  const yesNo = (v: boolean) => <Badge tone={v ? 'green' : 'neutral'}>{v ? t('ui.yes') : t('ui.no')}</Badge>;

  return (
    <>
      <PageHeader back="/team/customers" title={c.display_name ?? t('people.unnamed.customer')} meta={<CustomerStatusBadge status={c.status} />}
        actions={
          <>
            {c.status === 'active' && can(permissions, 'customers.suspend') && <Button size="sm" variant="danger" onClick={() => setDialog('suspend')}><UserX />{t('team.suspend')}</Button>}
            {c.status === 'suspended' && can(permissions, 'customers.reactivate') && <Button size="sm" variant="primary" onClick={() => setDialog('reactivate')}><UserCheck />{t('team.reactivate')}</Button>}
          </>
        } />
      {c.status === 'deletion_pending' && <Banner tone="amber" icon={<Info />} compact>{t('team.customers.deletionPending')}</Banner>}
      {notice && <Banner tone="green" icon={<UserCheck />} compact>{notice}</Banner>}

      <Block title={t('ui.details')}>
        <dl className="max-w-2xl">
          <Prop label={t('team.phone')}><MaskedPhone masked={c.phone_masked} onReveal={(purpose) => api.team.revealCustomerPhone(id, purpose)} /></Prop>
          <Prop label={t('team.customers.phoneVerified')}>{yesNo(c.phone_verified)}</Prop>
          <Prop label={t('team.cols.email')}><span dir="ltr">{c.email ?? '—'}</span></Prop>
          <Prop label={t('team.cols.language')}>{c.preferred_language === 'en' ? 'English' : 'العربية'}</Prop>
          <Prop label={t('team.cols.accountTypes')}><AccountTypes types={c.requested_account_types} /></Prop>
          <Prop label={t('team.customers.marketing')}>{yesNo(c.marketing_opt_in)}</Prop>
          <Prop label={t('team.customers.profileImage')}>{yesNo(c.has_profile_image)}</Prop>
          {c.active_devices !== undefined && <Prop label={t('team.cols.devices')}><span className="num">{c.active_devices}</span></Prop>}
          <Prop label={t('team.cols.created')}>{fmtDateTime(c.created_at)}</Prop>
        </dl>
        <p className="mt-3 text-xs text-ink-500">{t('team.customers.revealHint')}</p>
      </Block>

      {c.status === 'suspended' && (
        <Block title={t('team.status.suspended')}>
          <dl className="max-w-2xl">
            {c.suspended_at && <Prop label={t('team.customers.suspendedAt')}>{fmtDateTime(c.suspended_at)}</Prop>}
            <Prop label={t('team.customers.userMessage')}><span className="whitespace-pre-line">{c.suspension_user_message ?? '—'}</span></Prop>
          </dl>
        </Block>
      )}

      <StatusDialog kind={dialog} customer={c} onClose={() => setDialog(null)} onDone={(updated) => {
        setDialog(null);
        setNotice(t('team.actions.done'));
        // Suspend/reactivate responses leave out active_devices.
        qc.setQueryData<Customer>(['customers', 'one', id], (old) => ({ ...updated, active_devices: updated.active_devices ?? (updated.status === 'suspended' ? 0 : old?.active_devices) }));
        void qc.invalidateQueries({ queryKey: ['customers', 'list'] });
      }} />
    </>
  );
}

/** Suspend (reason + optional message to the customer) or reactivate (reason). */
function StatusDialog({ kind, customer, onClose, onDone }: {
  kind: 'suspend' | 'reactivate' | null; customer: Customer; onClose: () => void; onDone: (c: Customer) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [message, setMessage] = useState('');
  const mut = useMutation({
    mutationFn: () => kind === 'suspend'
      ? api.team.suspendCustomer(customer.id, reason.trim(), message.trim() || undefined)
      : api.team.reactivateCustomer(customer.id, reason.trim()),
    onSuccess: onDone,
  });
  useEffect(() => { if (kind) { setReason(''); setMessage(''); mut.reset(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);
  const msgLen = message.trim().length;
  const valid = reason.trim().length >= 3 && (msgLen === 0 || msgLen >= 3);
  return (
    <Dialog open={!!kind} onClose={onClose} title={kind === 'suspend' ? t('team.suspend') : t('team.reactivate')}
      description={kind === 'suspend' ? t('team.customers.suspendHint') : t('team.customers.reactivateHint')}
      footer={<>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant={kind === 'suspend' ? 'danger' : 'primary'} loading={mut.isPending} disabled={!valid} onClick={() => mut.mutate()}>
          {kind === 'suspend' ? t('team.suspend') : t('team.reactivate')}
        </Button>
      </>}>
      <div className="space-y-4">
        <Field label={t('common.reason')} hint={t('team.customers.reasonHint')} error={errorFor(mut.error, 'reason')}>
          <TextArea autoFocus maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        {kind === 'suspend' && (
          <Field label={`${t('team.customers.userMessage')} ${t('ui.optional')}`} hint={t('team.customers.userMessageHint')} error={errorFor(mut.error, 'user_message')}>
            <TextArea className="min-h-20" maxLength={500} value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
        )}
        <FormError error={mut.error} except={['reason', 'user_message']} />
      </div>
    </Dialog>
  );
}
