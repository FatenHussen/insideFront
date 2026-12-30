import type { TFunction } from 'i18next';
import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, Lock, Pencil, Plus, ShieldCheck, Trash2 } from 'lucide-react';
import { api } from '@/api';
import type { PermissionItem, Role } from '@/api/modules/team';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, TextArea, TextInput, errorFor } from '@/components/ui/Form';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { Banner, Prop } from '@/components/ui/Section';
import { cn } from '@/lib/cn';
import { Block, PermissionGroups, TeamHeader, groupByModule } from './shared';

const roleLabel = (t: TFunction, name: string) => t(`roles.${name}`, { defaultValue: name });

/* ---------------------------------------------------------------- Roles list (§9.2) */

export function Roles() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useQuery({ queryKey: ['roles', 'list', page], queryFn: () => api.team.roles({ page }), placeholderData: keepPreviousData });
  return (
    <>
      <TeamHeader actions={can(permissions, 'roles.manage') ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('team.roles.create')}</Button> : undefined} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/team/roles/${r.id}`)} empty={t('ui.noResults')} emptyIcon={<ShieldCheck />}
        columns={[
          { key: 'name', header: t('team.cols.name'), cell: (r) => (
            <div>
              <div className="font-medium text-ink-950">{roleLabel(t, r.name)}</div>
              <bdi dir="ltr" className="num text-xs text-ink-500">{r.name}</bdi>
            </div>
          ) },
          { key: 'kind', header: '', cell: (r) => <Badge tone={r.is_built_in ? 'neutral' : 'brand'}>{r.is_built_in ? t('team.builtIn') : t('team.custom')}</Badge> },
          { key: 'n', header: t('team.cols.staffCount'), cell: (r) => <span className="num">{r.staff_count ?? '—'}</span> },
          { key: 'p', header: t('team.cols.permissions'), cell: (r) => <span className="num text-ink-700">{r.permissions.length}</span> },
        ]} />
      <CreateRole open={creating} onClose={() => setCreating(false)} onCreated={(r) => navigate(`/team/roles/${r.id}`)} />
    </>
  );
}

/** GET /permissions (needs permissions.view), or null without it. */
function usePermissionCatalog(enabled = true) {
  const allowed = can(usePermissions(), 'permissions.view');
  const q = useQuery({ queryKey: ['permissions', 'catalog'], queryFn: api.team.permissions, enabled: allowed && enabled, staleTime: 10 * 60_000 });
  return { allowed, ...q };
}

/* ---------------------------------------------------------------- Create role (§9.3) */

function CreateRole({ open, onClose, onCreated }: { open: boolean; onClose: () => void; onCreated: (r: Role) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const canGrant = can(permissions, 'permissions.assign');
  const catalog = usePermissionCatalog(open && canGrant);
  const [name, setName] = useState('');
  const [picked, setPicked] = useState<string[]>([]);
  const mut = useMutation({
    mutationFn: () => api.team.createRole({ name: name.trim(), ...(picked.length ? { permission_ids: picked } : {}) }),
    onSuccess: (r) => { void qc.invalidateQueries({ queryKey: ['roles'] }); onClose(); onCreated(r); },
  });
  useEffect(() => { if (open) { setName(''); setPicked([]); mut.reset(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  return (
    <Dialog open={open} onClose={onClose} title={t('team.roles.create')} size={canGrant && catalog.allowed ? 'xl' : 'md'} footer={<>
      <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" loading={mut.isPending} disabled={!/^[a-z][a-z0-9_]{2,99}$/.test(name.trim())} onClick={() => mut.mutate()}>{t('ui.create')}</Button>
    </>}>
      <div className="space-y-4">
        <Field label={t('team.cols.name')} hint={t('team.roles.nameHint')} error={errorFor(mut.error, 'name')}>
          <TextInput dir="ltr" autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value.toLowerCase())} />
        </Field>
        {canGrant && catalog.allowed && (
          <Field label={`${t('team.roles.initialPermissions')} ${t('ui.optional')}`} error={errorFor(mut.error, 'permission_ids')}>
            {catalog.isPending ? <Loading /> : catalog.isError ? <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
              : <PermissionPicker items={catalog.data.items} selected={picked} onChange={setPicked} />}
          </Field>
        )}
        <FormError error={mut.error} except={['name', 'permission_ids']} />
      </div>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- Role detail (§9.4–§9.7) */

export function RoleDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['roles', 'one', id], queryFn: () => api.team.role(id) });
  const [renaming, setRenaming] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [editing, setEditing] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const saved = (r: Role) => {
    // Write responses leave out staff_count: keep the one already shown.
    qc.setQueryData<Role>(['roles', 'one', id], (old) => ({ ...r, staff_count: r.staff_count ?? old?.staff_count }));
    void qc.invalidateQueries({ queryKey: ['roles', 'list'] });
    void qc.invalidateQueries({ queryKey: ['roles', 'all'] });
    setNotice(t('ui.saved'));
  };
  const del = useMutation({
    mutationFn: (reason: string) => api.team.deleteRole(id, reason),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['roles'] }); navigate('/team/roles'); },
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const role = q.data;
  const manage = can(permissions, 'roles.manage');
  const inUse = (role.staff_count ?? 0) > 0;
  const canEditPerms = manage && can(permissions, 'permissions.assign') && role.name !== 'admin';

  return (
    <>
      <PageHeader back="/team/roles" title={roleLabel(t, role.name)} subtitle={role.name}
        meta={<Badge tone={role.is_built_in ? 'neutral' : 'brand'}>{role.is_built_in ? t('team.builtIn') : t('team.custom')}</Badge>}
        actions={manage && !role.is_built_in ? (
          <>
            <Button size="sm" onClick={() => setRenaming(true)}><Pencil />{t('team.roles.rename')}</Button>
            <Button size="sm" variant="danger" disabled={inUse} title={inUse ? t('team.roles.inUse') : undefined} onClick={() => { del.reset(); setDeleting(true); }}>
              <Trash2 />{t('team.roles.delete')}
            </Button>
          </>
        ) : undefined} />
      {role.is_built_in && manage && <Banner tone="sky" icon={<Lock />} compact>{t('team.roles.builtInLocked')}</Banner>}
      {notice && <Banner tone="green" icon={<ShieldCheck />} compact>{notice}</Banner>}

      <Block title={t('ui.details')}>
        <dl className="max-w-2xl">
          <Prop label={t('team.cols.name')}><bdi dir="ltr" className="num">{role.name}</bdi></Prop>
          <Prop label={t('team.cols.staffCount')}><span className="num">{role.staff_count ?? '—'}</span></Prop>
          <Prop label={t('team.cols.permissions')}><span className="num">{role.permissions.length}</span></Prop>
        </dl>
      </Block>

      <Block title={t('team.cols.permissions')}
        aside={canEditPerms ? <Button size="sm" onClick={() => setEditing(true)}><ShieldCheck />{t('team.roles.editPermissions')}</Button>
          : role.name === 'admin' && manage ? <span className="text-xs text-ink-500">{t('team.roles.adminLocked')}</span> : undefined}>
        {role.permissions.length
          ? <PermissionGroups groups={groupByModule(role.permissions)} />
          : <p className="text-[13px] text-ink-500">{t('team.roles.noPermissions')}</p>}
      </Block>

      <RenameRole open={renaming} onClose={() => setRenaming(false)} role={role} onSaved={(r) => { setRenaming(false); saved(r); }} />
      <EditPermissions open={editing} onClose={() => setEditing(false)} role={role} onSaved={(r) => { setEditing(false); saved(r); }} />
      <ConfirmDialog open={deleting} onClose={() => setDeleting(false)} title={t('team.roles.delete')} description={t('team.roles.deleteHint')}
        danger reason="required" loading={del.isPending} error={del.error} confirmLabel={t('ui.delete')}
        onConfirm={(reason) => reason && del.mutate(reason)} />
    </>
  );
}

function RenameRole({ open, onClose, role, onSaved }: { open: boolean; onClose: () => void; role: Role; onSaved: (r: Role) => void }) {
  const { t } = useTranslation();
  const [name, setName] = useState(role.name);
  const mut = useMutation({ mutationFn: () => api.team.renameRole(role.id, name.trim()), onSuccess: onSaved });
  useEffect(() => { if (open) { setName(role.name); mut.reset(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, role.name]);
  return (
    <Dialog open={open} onClose={onClose} title={t('team.roles.rename')} footer={<>
      <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" loading={mut.isPending} disabled={name.trim() === role.name || !/^[a-z][a-z0-9_]{2,99}$/.test(name.trim())} onClick={() => mut.mutate()}>{t('common.save')}</Button>
    </>}>
      <div className="space-y-4">
        <Field label={t('team.cols.name')} hint={t('team.roles.nameHint')} error={errorFor(mut.error, 'name')}>
          <TextInput dir="ltr" autoFocus maxLength={100} value={name} onChange={(e) => setName(e.target.value.toLowerCase())} />
        </Field>
        <p className="text-xs text-amber-700">{t('team.roles.renameWarning')}</p>
        <FormError error={mut.error} except={['name']} />
      </div>
    </Dialog>
  );
}

function EditPermissions({ open, onClose, role, onSaved }: { open: boolean; onClose: () => void; role: Role; onSaved: (r: Role) => void }) {
  const { t } = useTranslation();
  const catalog = usePermissionCatalog(open);
  const [picked, setPicked] = useState<string[]>([]);
  const [reason, setReason] = useState('');
  const mut = useMutation({ mutationFn: () => api.team.assignPermissions(role.id, picked, reason.trim()), onSuccess: onSaved });
  useEffect(() => { if (open) { setPicked(role.permissions.map((p) => p.id)); setReason(''); mut.reset(); } // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, role]);
  // Without the catalog only the role's own permissions can be shown (and removed).
  const items: PermissionItem[] = catalog.data?.items ?? role.permissions.map((p) => ({ ...p, guard_name: 'staff' }));
  return (
    <Dialog open={open} onClose={onClose} title={t('team.roles.editPermissions')} description={t('team.roles.permissionsWarning')} size="xl" footer={<>
      <span className="me-auto self-center text-xs text-ink-500">{t('team.roles.selected', { n: picked.length })}</span>
      <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
      <Button size="sm" variant="primary" loading={mut.isPending} disabled={reason.trim().length < 3 || picked.length > 100} onClick={() => mut.mutate()}>{t('team.roles.savePermissions')}</Button>
    </>}>
      <div className="space-y-4">
        {!catalog.allowed && <p className="text-xs text-amber-700">{t('team.roles.catalogUnavailable')}</p>}
        {catalog.allowed && catalog.isPending ? <Loading />
          : catalog.isError ? <ErrorState error={catalog.error} onRetry={() => catalog.refetch()} />
          : <PermissionPicker items={items} selected={picked} onChange={setPicked} />}
        <Field label={t('common.reason')} error={errorFor(mut.error, 'reason')}>
          <TextArea className="min-h-20" maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError error={mut.error} except={['reason']} />
      </div>
    </Dialog>
  );
}

/**
 * Checkbox grid of permissions grouped by module. A permission the signed-in staff member does
 * not hold cannot be granted (the API answers 403), so it is shown disabled unless already selected.
 */
function PermissionPicker({ items, selected, onChange }: { items: PermissionItem[]; selected: string[]; onChange: (ids: string[]) => void }) {
  const { t } = useTranslation();
  const mine = usePermissions();
  const groups = useMemo(() => {
    const map = new Map<string, PermissionItem[]>();
    for (const p of items) map.set(p.module, [...(map.get(p.module) ?? []), p]);
    return [...map.entries()].sort(([a], [b]) => a.localeCompare(b));
  }, [items]);
  const toggle = (pid: string) => onChange(selected.includes(pid) ? selected.filter((x) => x !== pid) : [...selected, pid]);
  return (
    <div className="space-y-3">
      {groups.map(([module, perms]) => {
        const grantable = perms.filter((p) => mine.includes(p.name)).map((p) => p.id);
        const allOn = grantable.length > 0 && grantable.every((pid) => selected.includes(pid));
        return (
          <fieldset key={module} className="rounded-xl border border-line">
            <legend className="sr-only">{module}</legend>
            <div className="flex items-center justify-between gap-3 border-b border-line bg-paper/70 px-3.5 py-2">
              <span className="text-xs font-semibold text-ink-800">{module}</span>
              {grantable.length > 0 && (
                <button type="button" className="text-xs font-medium text-brand-700 hover:underline"
                  onClick={() => onChange(allOn ? selected.filter((x) => !grantable.includes(x)) : [...new Set([...selected, ...grantable])])}>
                  {allOn ? t('team.roles.clearAll') : t('team.roles.selectAll')}
                </button>
              )}
            </div>
            <div className="grid gap-x-4 p-2 sm:grid-cols-2">
              {[...perms].sort((a, b) => a.name.localeCompare(b.name)).map((p) => {
                const held = mine.includes(p.name);
                const on = selected.includes(p.id);
                return (
                  <label key={p.id} title={held ? undefined : t('team.roles.notHeld')}
                    className={cn('flex items-center gap-2.5 rounded-lg px-1.5 py-1.5', held || on ? 'cursor-pointer hover:bg-paper' : 'cursor-not-allowed opacity-50')}>
                    <input type="checkbox" className="size-4 accent-brand-500" checked={on} disabled={!held && !on} onChange={() => toggle(p.id)} />
                    <bdi dir="ltr" className="num truncate text-[12.5px] text-ink-800">{p.name}</bdi>
                    {!held && <Lock className="size-3 shrink-0 text-ink-400" aria-hidden />}
                  </label>
                );
              })}
            </div>
          </fieldset>
        );
      })}
    </div>
  );
}

/* ---------------------------------------------------------------- Permission catalog (§9.1) */

export function PermissionCatalog() {
  const { t } = useTranslation();
  const mine = usePermissions();
  const q = usePermissionCatalog();
  return (
    <>
      <TeamHeader subtitle={t('team.permissions.subtitle')} />
      {q.isPending ? <Loading /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (
        <Block title={t('team.tabs.permissions')} aside={<span className="num text-xs text-ink-500">{t('team.roles.count', { n: q.data.items.length })}</span>}>
          <PermissionGroups groups={groupByModule(q.data.items)} mine={mine} />
          <p className="mt-4 flex items-center gap-2 text-xs text-ink-500"><Check className="size-3.5 text-green-600" aria-hidden />{t('team.permissions.mine')}</p>
        </Block>
      )}
    </>
  );
}
