import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Info, KeyRound, LogOut, Mail, Pencil, ShieldCheck, UserCheck, UserPlus, UserX, Users } from 'lucide-react';
import { api } from '@/api';
import type { StaffMember } from '@/domain/types';
import type { CreateStaffInput } from '@/api/modules/team';
import { can } from '@/domain/rbac';
import { useCurrentUser, usePermissions } from '@/features/auth/sessionStore';
import { Avatar } from '@/components/ui/Avatar';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, FormGrid, TextArea, TextInput, errorFor } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { Banner, Prop } from '@/components/ui/Section';
import { fmtDateTime, fmtRelative } from '@/lib/format';
import { Block, PermissionGroups, StaffStatusBadge, TeamHeader, groupByModule } from './shared';

/* ---------------------------------------------------------------- List (§8.1) */

export function StaffIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<StaffMember['status'] | ''>('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['staff', 'list', { page, search, status }],
    queryFn: () => api.team.staff({ page, search: search.trim() || undefined, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <TeamHeader actions={can(permissions, 'staff.create') ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><UserPlus />{t('team.createStaff')}</Button> : undefined} />
      <FilterBar>
        <SearchInput value={search} onChange={(v) => { setSearch(v.slice(0, 100)); setPage(1); }} />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={(['active', 'suspended', 'invited'] as const).map((s) => ({ value: s, label: t(`team.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/team/staff/${r.id}`)}
        empty={t('ui.noResults')} emptyIcon={<Users />}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => (
            <div className="flex min-w-0 items-center gap-3">
              <Avatar name={r.full_name} />
              <div className="min-w-0">
                <div className="font-medium text-ink-950">{r.full_name}</div>
                {r.email && <bdi dir="ltr" className="block w-fit truncate text-xs text-ink-500">{r.email}</bdi>}
              </div>
            </div>
          ) },
          { key: 'user', header: t('team.cols.username'), cell: (r) => <bdi dir="ltr" className="num text-ink-700">{r.username}</bdi> },
          { key: 'status', header: t('ui.status'), cell: (r) => <StaffStatusBadge status={r.status} /> },
          { key: 'roles', header: t('team.tabs.roles'), cell: (r) => r.roles.length ? (
            <div className="flex flex-wrap gap-1">{r.roles.map((x) => <Badge key={x.id}>{t(`roles.${x.name}`, { defaultValue: x.name })}</Badge>)}</div>
          ) : <span className="text-ink-400">{t('team.roles.none')}</span> },
          { key: 'mfa', header: t('team.cols.mfa'), className: 'hidden md:table-cell', cell: (r) => (
            <Badge tone={r.mfa_enabled ? 'green' : 'amber'}>{r.mfa_enabled ? t('team.mfa.on') : t('team.mfa.off')}</Badge>
          ) },
          { key: 'last', header: t('team.cols.lastLogin'), className: 'hidden lg:table-cell', cell: (r) => (
            <span className="text-ink-500">{r.last_login_at ? fmtRelative(r.last_login_at) : t('team.never')}</span>
          ) },
        ]} />
      <CreateStaff open={creating} onClose={() => setCreating(false)} onCreated={(s) => navigate(`/team/staff/${s.id}`)} />
    </>
  );
}

/* ---------------------------------------------------------------- Create (§8.2) */

function CreateStaff({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (s: StaffMember) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [mode, setMode] = useState<'invite' | 'password'>('invite');
  const [form, setForm] = useState({ username: '', full_name: '', email: '', password: '', password_confirmation: '' });
  const set = (k: keyof typeof form) => (e: { target: { value: string } }) => setForm({ ...form, [k]: e.target.value });
  const mut = useMutation({
    mutationFn: () => {
      const input: CreateStaffInput = { username: form.username.trim(), full_name: form.full_name.trim(), email: form.email.trim() || null };
      if (mode === 'password') Object.assign(input, { password: form.password, password_confirmation: form.password_confirmation });
      else input.email = form.email.trim();
      return api.team.createStaff(input);
    },
    onSuccess: (s) => { void qc.invalidateQueries({ queryKey: ['staff'] }); onClose(); onCreated(s); },
  });
  useEffect(() => {
    if (open) { setMode('invite'); setForm({ username: '', full_name: '', email: '', password: '', password_confirmation: '' }); mut.reset(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  const e = mut.error;
  const valid = form.username.trim().length >= 3 && form.full_name.trim() !== ''
    && (mode === 'invite' ? form.email.trim() !== '' : form.password.length >= 12 && form.password === form.password_confirmation);
  return (
    <Dialog open={open} onClose={onClose} title={t('team.createStaff')} size="lg"
      description={mode === 'invite' ? t('team.inviteHint') : t('team.create.passwordHint')}
      footer={<>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={mut.isPending} disabled={!valid} onClick={() => mut.mutate()}>{t('ui.create')}</Button>
      </>}>
      <div className="space-y-4">
        <Segmented label={t('team.create.mode')} value={mode} onChange={setMode}
          options={[{ value: 'invite', label: t('team.create.invite') }, { value: 'password', label: t('team.create.password') }]} />
        <FormGrid>
          <Field label={t('team.cols.username')} hint={t('team.create.usernameHint')} error={errorFor(e, 'username')}>
            <TextInput dir="ltr" autoComplete="off" maxLength={100} value={form.username} onChange={set('username')} />
          </Field>
          <Field label={t('team.cols.name')} error={errorFor(e, 'full_name')}>
            <TextInput maxLength={150} value={form.full_name} onChange={set('full_name')} />
          </Field>
          <Field label={t('team.cols.email')} className="sm:col-span-2" error={errorFor(e, 'email')}
            hint={mode === 'invite' ? t('team.create.emailHintInvite') : t('team.create.emailHintOptional')}>
            <TextInput dir="ltr" type="email" maxLength={254} value={form.email} onChange={set('email')} />
          </Field>
          {mode === 'password' && (
            <>
              <Field label={t('account.newPassword')} hint={t('team.create.passwordRules')} error={errorFor(e, 'password')}>
                <TextInput dir="ltr" type="password" autoComplete="new-password" maxLength={128} value={form.password} onChange={set('password')} />
              </Field>
              <Field label={t('team.create.confirm')} error={errorFor(e, 'password_confirmation')}>
                <TextInput dir="ltr" type="password" autoComplete="new-password" maxLength={128} value={form.password_confirmation} onChange={set('password_confirmation')} />
              </Field>
            </>
          )}
        </FormGrid>
        <p className="flex items-start gap-2 text-xs text-ink-500"><Info className="mt-px size-3.5 shrink-0" aria-hidden />{t('team.create.rolesAfter')}</p>
        <FormError error={e} except={['username', 'full_name', 'email', 'password', 'password_confirmation']} />
      </div>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- Detail (§8.3–§8.9) */

type ReasonAction = 'suspend' | 'reactivate' | 'revoke' | 'resetMfa';

export function StaffDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const me = useCurrentUser();
  const q = useQuery({ queryKey: ['staff', 'member', id], queryFn: () => api.team.staffMember(id) });
  const [editing, setEditing] = useState(false);
  const [assigning, setAssigning] = useState(false);
  const [action, setAction] = useState<ReasonAction | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const refresh = (s?: StaffMember) => {
    if (s) qc.setQueryData(['staff', 'member', id], s);
    void qc.invalidateQueries({ queryKey: ['staff'] });
  };
  const run = useMutation({
    mutationFn: async ({ kind, reason }: { kind: ReasonAction; reason: string }) => {
      if (kind === 'suspend') return api.team.suspendStaff(id, reason);
      if (kind === 'reactivate') return api.team.reactivateStaff(id, reason);
      if (kind === 'revoke') await api.team.revokeSessions(id, reason);
      else await api.team.resetMfa(id, reason);
      return undefined;
    },
    onSuccess: (s) => { setAction(null); setNotice(t('team.actions.done')); refresh(s ?? undefined); },
  });
  const resend = useMutation({
    mutationFn: () => api.team.resendInvitation(id),
    onSuccess: (s) => { setNotice(t('team.resent')); refresh(s); },
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data;
  const self = me?.id === row.id;
  const may = (p: string) => can(permissions, p) && !self;

  const dialogs: Record<ReasonAction, { title: string; hint: string; danger?: boolean }> = {
    suspend: { title: t('team.suspend'), hint: t('team.actions.suspendHint'), danger: true },
    reactivate: { title: t('team.reactivate'), hint: t('team.actions.reactivateHint') },
    revoke: { title: t('team.actions.revokeSessions'), hint: t('team.actions.revokeHint'), danger: true },
    resetMfa: { title: t('team.actions.resetMfa'), hint: t('team.actions.resetMfaHint'), danger: true },
  };

  return (
    <>
      <PageHeader back="/team" title={row.full_name} subtitle={row.username} meta={<StaffStatusBadge status={row.status} />}
        actions={
          <>
            {row.status === 'invited' && can(permissions, 'staff.create') && (
              <Button size="sm" loading={resend.isPending} onClick={() => resend.mutate()}><Mail />{t('team.resend')}</Button>
            )}
            {can(permissions, 'staff.update') && <Button size="sm" onClick={() => setEditing(true)}><Pencil />{t('ui.edit')}</Button>}
            {may('staff.roles.assign') && <Button size="sm" onClick={() => setAssigning(true)}><ShieldCheck />{t('team.roles.assign')}</Button>}
            {may('staff.sessions.revoke') && <Button size="sm" onClick={() => { run.reset(); setAction('revoke'); }}><LogOut />{t('team.actions.revokeSessions')}</Button>}
            {may('staff.mfa.reset') && <Button size="sm" onClick={() => { run.reset(); setAction('resetMfa'); }}><KeyRound />{t('team.actions.resetMfa')}</Button>}
            {row.status !== 'suspended' && may('staff.suspend') && <Button size="sm" variant="danger" onClick={() => { run.reset(); setAction('suspend'); }}><UserX />{t('team.suspend')}</Button>}
            {row.status === 'suspended' && may('staff.reactivate') && <Button size="sm" variant="primary" onClick={() => { run.reset(); setAction('reactivate'); }}><UserCheck />{t('team.reactivate')}</Button>}
          </>
        } />
      {self && <Banner tone="sky" icon={<Info />} compact>{t('team.self')}</Banner>}
      {notice && <Banner tone="green" icon={<UserCheck />} compact>{notice}</Banner>}
      {resend.isError && <FormError error={resend.error} className="px-7 py-2" />}

      <Block title={t('ui.details')}>
        <dl className="max-w-2xl">
          <Prop label={t('team.cols.username')}><bdi dir="ltr" className="num">{row.username}</bdi></Prop>
          <Prop label={t('team.cols.email')}><span dir="ltr">{row.email ?? '—'}</span></Prop>
          <Prop label={t('ui.status')}><StaffStatusBadge status={row.status} /></Prop>
          <Prop label={t('team.cols.mfa')}><Badge tone={row.mfa_enabled ? 'green' : 'amber'}>{row.mfa_enabled ? t('team.mfa.on') : t('team.mfa.off')}</Badge></Prop>
          <Prop label={t('team.cols.lastLogin')}>{row.last_login_at ? fmtDateTime(row.last_login_at) : t('team.never')}</Prop>
          <Prop label={t('team.cols.created')}>{fmtDateTime(row.created_at)}</Prop>
          {row.invitation && (
            <Prop label={t('team.invitation')}>
              <span className="inline-flex flex-wrap items-center justify-end gap-2">
                <Badge tone={row.invitation.status === 'pending' ? 'amber' : row.invitation.status === 'accepted' ? 'green' : 'neutral'}>
                  {t(`team.invitationStatus.${row.invitation.status}`)}
                </Badge>
                {row.invitation.sent_at ? <span className="text-xs text-ink-500">{fmtDateTime(row.invitation.sent_at)}</span>
                  : <Badge tone="red">{t('team.mailFailed')}</Badge>}
                <span className="text-xs text-ink-500">{t('ui.to')}: {fmtDateTime(row.invitation.expires_at)}</span>
              </span>
            </Prop>
          )}
        </dl>
      </Block>

      <Block title={t('team.tabs.roles')}>
        {row.roles.length ? (
          <div className="flex flex-wrap gap-1.5">{row.roles.map((r) => <Badge key={r.id} tone="brand">{t(`roles.${r.name}`, { defaultValue: r.name })}</Badge>)}</div>
        ) : <p className="text-[13px] text-ink-500">{t('team.roles.none')}</p>}
      </Block>

      <Block title={t('team.cols.permissions')} aside={<span className="num text-xs text-ink-500">{t('team.roles.count', { n: row.permissions.length })}</span>}>
        {row.permissions.length
          ? <PermissionGroups groups={groupByModule(row.permissions.map((name) => ({ name, module: name.split('.')[0] ?? '' })))} />
          : <p className="text-[13px] text-ink-500">{t('team.roles.noPermissions')}</p>}
        <p className="mt-4 text-xs text-ink-500">{t('team.hierarchyHint')}</p>
      </Block>

      <EditStaff open={editing} onClose={() => setEditing(false)} row={row} onSaved={(s) => { setEditing(false); setNotice(t('ui.saved')); refresh(s); }} />
      <AssignRoles open={assigning} onClose={() => setAssigning(false)} row={row} onSaved={(s) => { setAssigning(false); setNotice(t('ui.saved')); refresh(s); }} />
      <ConfirmDialog open={!!action} onClose={() => setAction(null)} title={action ? dialogs[action].title : ''}
        description={action ? dialogs[action].hint : undefined} danger={action ? dialogs[action].danger : false}
        reason="required" minLength={3} loading={run.isPending} error={run.error}
        onConfirm={(reason) => action && reason && run.mutate({ kind: action, reason })} />
    </>
  );
}

function EditStaff({ open, onClose, row, onSaved }: { open: boolean; onClose: () => void; row: StaffMember; onSaved: (s: StaffMember) => void }) {
  const { t } = useTranslation();
  const [form, setForm] = useState({ username: row.username, full_name: row.full_name, email: row.email ?? '' });
  const mut = useMutation({
    mutationFn: () => {
      const input: { username?: string; full_name?: string; email?: string | null } = {};
      if (form.username.trim() !== row.username) input.username = form.username.trim();
      if (form.full_name.trim() !== row.full_name) input.full_name = form.full_name.trim();
      if (form.email.trim() !== (row.email ?? '')) input.email = form.email.trim() || null;
      return api.team.updateStaff(row.id, input);
    },
    onSuccess: onSaved,
  });
  useEffect(() => {
    if (open) { setForm({ username: row.username, full_name: row.full_name, email: row.email ?? '' }); mut.reset(); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, row]);
  const changed = form.username.trim() !== row.username || form.full_name.trim() !== row.full_name || form.email.trim() !== (row.email ?? '');
  const e = mut.error;
  return (
    <Dialog open={open} onClose={onClose} title={t('team.edit.title')} footer={<>
      <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" loading={mut.isPending} disabled={!changed} onClick={() => mut.mutate()}>{t('ui.saveChanges')}</Button>
    </>}>
      <div className="space-y-4">
        <Field label={t('team.cols.username')} hint={t('team.create.usernameHint')} error={errorFor(e, 'username')}>
          <TextInput dir="ltr" maxLength={100} value={form.username} onChange={(ev) => setForm({ ...form, username: ev.target.value })} />
        </Field>
        <Field label={t('team.cols.name')} error={errorFor(e, 'full_name')}>
          <TextInput maxLength={150} value={form.full_name} onChange={(ev) => setForm({ ...form, full_name: ev.target.value })} />
        </Field>
        <Field label={t('team.cols.email')} error={errorFor(e, 'email')}>
          <TextInput dir="ltr" type="email" maxLength={254} value={form.email} onChange={(ev) => setForm({ ...form, email: ev.target.value })} />
        </Field>
        <p className="text-xs text-amber-700">{t('team.edit.sessionsWarning')}</p>
        {row.status === 'invited' && <p className="text-xs text-amber-700">{t('team.edit.invitedWarning')}</p>}
        <FormError error={e} except={['username', 'full_name', 'email']} />
      </div>
    </Dialog>
  );
}

function AssignRoles({ open, onClose, row, onSaved }: { open: boolean; onClose: () => void; row: StaffMember; onSaved: (s: StaffMember) => void }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const canList = can(permissions, 'roles.view');
  const roles = useQuery({ queryKey: ['roles', 'all'], queryFn: () => api.team.roles({ per_page: 100 }), enabled: open && canList });
  const [selected, setSelected] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) { setSelected(row.roles.map((r) => r.id)); setReason(''); mut.reset(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, row]);
  const mut = useMutation({ mutationFn: () => api.team.assignRoles(row.id, selected, reason.trim()), onSuccess: onSaved });
  const toggle = (rid: string) => setSelected((s) => (s.includes(rid) ? s.filter((x) => x !== rid) : [...s, rid]));
  return (
    <Dialog open={open} onClose={onClose} title={t('team.roles.assign')} description={t('team.roles.assignHint')} footer={<>
      <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" loading={mut.isPending} disabled={reason.trim().length < 3 || selected.length > 20} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <div className="space-y-4">
        {!canList ? <p className="text-[13px] text-amber-700">{t('team.roles.needRolesView')}</p>
          : roles.isPending ? <Loading />
          : roles.isError ? <ErrorState error={roles.error} onRetry={() => roles.refetch()} />
          : (
            <fieldset className="divide-y divide-line rounded-xl border border-line" aria-label={t('team.tabs.roles')}>
              {roles.data.data.map((r) => (
                <label key={r.id} className="flex cursor-pointer items-center justify-between gap-3 px-3.5 py-2.5 hover:bg-paper">
                  <span className="flex items-center gap-2.5">
                    <input type="checkbox" className="size-4 accent-brand-500" checked={selected.includes(r.id)} onChange={() => toggle(r.id)} />
                    <span className="text-[13.5px] font-medium text-ink-900">{t(`roles.${r.name}`, { defaultValue: r.name })}</span>
                    <bdi dir="ltr" className="num text-xs text-ink-400">{r.name}</bdi>
                  </span>
                  <span className="num text-xs text-ink-500">{t('team.roles.count', { n: r.permissions.length })}</span>
                </label>
              ))}
            </fieldset>
          )}
        <Field label={t('common.reason')} error={errorFor(mut.error, 'reason')}>
          <TextArea className="min-h-20" maxLength={1000} value={reason} onChange={(ev) => setReason(ev.target.value)} />
        </Field>
        <p className="text-xs text-amber-700">{t('team.roles.assignWarning')}</p>
        <FormError error={mut.error} except={['reason']} />
      </div>
    </Dialog>
  );
}
