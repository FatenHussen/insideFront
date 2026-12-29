import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import type { StaffMember } from '@/domain/types';
import type { Customer } from '@/api/modules/team';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { Badge, type Tone } from '@/components/ui/Badge';
import { GUTTER } from '@/components/ui/Section';
import { cn } from '@/lib/cn';

/** The team area's tabs, each shown only to staff who may open its list route. */
export function useTeamTabs() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return [
    ...(can(permissions, 'staff.view') ? [{ to: '/team', label: t('team.tabs.staff'), end: true }] : []),
    ...(can(permissions, 'roles.view') ? [{ to: '/team/roles', label: t('team.tabs.roles') }] : []),
    ...(can(permissions, 'permissions.view') ? [{ to: '/team/permissions', label: t('team.tabs.permissions') }] : []),
    ...(can(permissions, 'customers.view') ? [{ to: '/team/customers', label: t('team.tabs.customers') }] : []),
  ];
}

/** Page header of the team area's list screens. */
export function TeamHeader({ subtitle, actions }: { subtitle?: string; actions?: ReactNode }) {
  const { t } = useTranslation();
  const tabs = useTeamTabs();
  return <PageHeader icon={Users} title={t('nav.team')} subtitle={subtitle ?? t('team.subtitle')} actions={actions} tabs={<TabLinks items={tabs} />} />;
}

/** "Back to the list" link above a detail page. */
export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('border-b border-line bg-surface py-2.5', GUTTER)}>
      <Link to={to} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('common.back')}
      </Link>
    </div>
  );
}

const staffTones: Record<StaffMember['status'], Tone> = { active: 'green', suspended: 'red', invited: 'amber' };
export function StaffStatusBadge({ status }: { status: StaffMember['status'] }) {
  const { t } = useTranslation();
  return <Badge tone={staffTones[status]} dot>{t(`team.status.${status}`)}</Badge>;
}

const customerTones: Record<Customer['status'], Tone> = { active: 'green', suspended: 'red', deletion_pending: 'neutral' };
export function CustomerStatusBadge({ status }: { status: Customer['status'] }) {
  const { t } = useTranslation();
  return <Badge tone={customerTones[status]} dot>{t(`team.customers.status.${status}`)}</Badge>;
}

/** A labelled block of a detail page (title row + content), separated by hairlines. */
export function Block({ title, aside, children, className }: { title: ReactNode; aside?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('border-b border-line py-5', GUTTER, className)}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-[13.5px] font-semibold text-ink-950">{title}</h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

/** Permissions grouped by module, as chips. */
export function PermissionGroups({ groups, mine }: { groups: [string, string[]][]; mine?: readonly string[] }) {
  return (
    <div className="space-y-4">
      {groups.map(([module, names]) => (
        <div key={module}>
          <p className="mb-1.5 text-xs font-medium text-ink-500">{module}</p>
          <div className="flex flex-wrap gap-1.5">
            {names.map((n) => (
              <Badge key={n} tone={mine && !mine.includes(n) ? 'neutral' : 'sky'}><bdi dir="ltr" className="num">{n}</bdi></Badge>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

/** Groups permission names by their module; unknown names go under "Other". */
export function groupByModule(items: { name: string; module: string }[]): [string, string[]][] {
  const map = new Map<string, string[]>();
  for (const p of items) map.set(p.module || 'Other', [...(map.get(p.module || 'Other') ?? []), p.name]);
  return [...map.entries()].sort(([a], [b]) => a.localeCompare(b)).map(([m, names]) => [m, names.sort()]);
}
