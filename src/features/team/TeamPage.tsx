import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Users } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

export function TeamPage() {
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'roles') return <Roles />;
  if (tab === 'customers' && id) return <CustomerDetail id={id} />;
  if (tab === 'customers') return <Customers />;
  if (tab === 'staff' && id) return <StaffDetail id={id} />;
  return <StaffIndex />;
}

function teamTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'staff.view') ? [{ to: '/team', label: t('team.tabs.staff') }] : []),
    ...(can(permissions, 'roles.view') ? [{ to: '/team/roles', label: t('team.tabs.roles') }] : []),
    ...(can(permissions, 'customers.view') ? [{ to: '/team/customers', label: t('team.tabs.customers') }] : []),
  ];
}

function StaffIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['staff', { page, search, status }],
    queryFn: () => api.team.staff({ page, search: search || undefined, status: (status || undefined) as 'active' | 'suspended' | 'invited' | undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Users} title={t('nav.team')} subtitle={t('team.subtitle')} tabs={<TabLinks items={teamTabs(t, permissions)} />}
        actions={can(permissions, 'staff.create') ? <Button size="sm" onClick={() => setCreating(true)}>{t('team.createStaff')}</Button> : undefined} />
      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={['active', 'suspended', 'invited'].map((s) => ({ value: s, label: t(`team.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/team/staff/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => r.full_name },
          { key: 'user', header: t('team.cols.username'), cell: (r) => r.username },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge>{t(`team.status.${r.status}`)}</Badge> },
          { key: 'roles', header: t('team.tabs.roles'), cell: (r) => r.roles.map((x) => x.name).join(', ') || '—' },
        ]} />
      <CreateStaff open={creating} onClose={() => setCreating(false)} />
    </>
  );
}

function CreateStaff({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [username, setUsername] = useState('');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const mut = useMutation({
    mutationFn: () => api.team.createStaff({ username, full_name: fullName, email }),
    onSuccess: () => { onClose(); void qc.invalidateQueries({ queryKey: ['staff'] }); },
  });
  return (
    <Dialog open={open} onClose={onClose} title={t('team.createStaff')} description={t('team.inviteHint')} footer={
      <Button size="sm" loading={mut.isPending} onClick={() => mut.mutate()}>{t('ui.create')}</Button>
    }>
      <div className="space-y-3">
        <Field label={t('team.cols.username')}><input className={inputClass} value={username} onChange={(e) => setUsername(e.target.value)} /></Field>
        <Field label={t('team.cols.name')}><input className={inputClass} value={fullName} onChange={(e) => setFullName(e.target.value)} /></Field>
        <Field label={t('team.cols.email')}><input className={inputClass} type="email" value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
      </div>
    </Dialog>
  );
}

function StaffDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['staff', id], queryFn: () => api.team.staffMember(id) });
  const [suspend, setSuspend] = useState(false);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['staff'] }); };
  const suspendMut = useMutation({ mutationFn: (reason: string) => api.team.suspendStaff(id, reason), onSuccess: () => { setSuspend(false); refresh(); } });
  const resend = useMutation({ mutationFn: () => api.team.resendInvitation(id), onSuccess: refresh });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  return (
    <>
      <PageHeader title={row.full_name} subtitle={row.username}
        actions={
          <>
            {row.status === 'invited' && can(permissions, 'staff.create') && <Button size="sm" loading={resend.isPending} onClick={() => resend.mutate()}>{t('team.resend')}</Button>}
            {row.status === 'active' && can(permissions, 'staff.suspend') && <Button size="sm" variant="danger" onClick={() => setSuspend(true)}>{t('team.suspend')}</Button>}
          </>
        } />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.status')}>{t(`team.status.${row.status}`)}</Prop>
        <Prop label={t('team.cols.email')}>{row.email ?? '—'}</Prop>
        <Prop label={t('team.tabs.roles')}>{row.roles.map((r) => r.name).join(', ') || '—'}</Prop>
        {row.invitation && <Prop label={t('team.invitation')}>{row.invitation.status}{row.invitation.sent_at ? '' : ` · ${t('team.mailFailed')}`}</Prop>}
      </div>
      <ConfirmDialog open={suspend} onClose={() => setSuspend(false)} title={t('team.suspend')} reason="required" danger
        confirmLabel={t('common.confirm')} loading={suspendMut.isPending} error={suspendMut.error} onConfirm={(reason) => reason && suspendMut.mutate(reason)} />
    </>
  );
}

function Roles() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({ queryKey: ['roles', page], queryFn: () => api.team.roles({ page }) });
  return (
    <>
      <PageHeader icon={Users} title={t('team.tabs.roles')} tabs={<TabLinks items={teamTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => r.name },
          { key: 'built', header: t('team.builtIn'), cell: (r) => r.is_built_in ? t('ui.yes') : t('ui.no') },
          { key: 'n', header: t('team.tabs.staff'), cell: (r) => r.staff_count ?? '—' },
        ]} />
    </>
  );
}

function Customers() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const q = useQuery({
    queryKey: ['customers', { page, search }],
    queryFn: () => api.team.customers({ page, search: search.trim().length >= 2 ? search.trim() : undefined }),
  });
  return (
    <>
      <PageHeader icon={Users} title={t('team.tabs.customers')} tabs={<TabLinks items={teamTabs(t, permissions)} />} />
      <FilterBar><SearchInput value={search} onChange={(v) => { setSearch(v); setPage(1); }} /></FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/team/customers/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => <PersonName name={r.display_name} role="customer" phoneMasked={r.phone_masked} /> },
          { key: 'email', header: t('team.cols.email'), cell: (r) => r.email ?? '—' },
          { key: 'status', header: t('ui.status'), cell: (r) => r.status },
        ]} />
    </>
  );
}

function CustomerDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['customers', id], queryFn: () => api.team.customer(id) });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  return (
    <>
      <PageHeader title={row.display_name ?? t('people.unnamed.customer')} />
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('ui.status')}>{row.status}</Prop>
        <Prop label={t('team.phone')}><MaskedPhone masked={row.phone_masked} onReveal={(purpose) => api.team.revealCustomerPhone(id, purpose)} /></Prop>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.created_at)}</Prop>
      </div>
    </>
  );
}
