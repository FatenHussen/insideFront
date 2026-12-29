import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Lock, ScrollText } from 'lucide-react';
import { api } from '@/api';
import type { AuditLogEntry, Paginated, SensitiveAccessEntry } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ExportButton } from '@/components/ui/ExportButton';
import { CELL, PaneToolbar } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Pager } from '@/components/ui/Pager';
import { Empty, ErrorState, SkeletonList } from '@/components/ui/States';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

type Kind = 'action' | 'access';

/** Read-only by design: the UI offers no edit or delete affordance (FR-ADM-12 م.ق-3). */
export function AuditPage() {
  const { kind } = useParams<{ kind: Kind }>();
  const { t } = useTranslation();
  const permissions = usePermissions();
  if (kind !== 'action' && kind !== 'access') return <Navigate to="/audit/action" replace />;

  return (
    <>
      <PageHeader
        icon={ScrollText}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        meta={<Badge tone="neutral"><Lock className="size-3" aria-hidden />{t('audit.readOnly')}</Badge>}
        actions={can(permissions, 'audit.export') ? (
          <ExportButton run={() => kind === 'action' ? api.audit.exportActions() : api.audit.exportAccess()} />
        ) : undefined}
        tabs={<TabLinks items={(['action', 'access'] as const).map((k) => ({ to: `/audit/${k}`, label: t(`audit.kinds.${k}`) }))} />}
      />
      {/* Keyed so the page number resets when switching logs. */}
      <AuditLog key={kind} kind={kind} />
    </>
  );
}

const shortId = (id: string | null) => (id ? id.slice(0, 8) : '—');

function AuditLog({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const q = useQuery<Paginated<AuditLogEntry | SensitiveAccessEntry>>({
    queryKey: ['audit', kind, page],
    queryFn: () => (kind === 'action' ? api.audit.actions({ page }) : api.audit.access({ page })),
    placeholderData: keepPreviousData,
  });
  const staff = useStaffDirectory();

  const actor = (type: string, id: string | null) => {
    if (type === 'staff_user') return staff.name(id) ?? t('audit.actorTypes.staff_user', { id: shortId(id) });
    return t(`audit.actorTypes.${type}`, { id: shortId(id), defaultValue: `${type} ${shortId(id)}` });
  };

  const cols = kind === 'action' ? ['at', 'actor', 'event', 'target', 'change'] as const : ['at', 'actor', 'target', 'field', 'purpose'] as const;

  return (
    <div className="flex flex-1 flex-col">
      {q.isPending ? <SkeletonList rows={10} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
        !q.data.data.length ? <Empty icon={<ScrollText />} className="flex-1" /> : (
          <>
            <PaneToolbar sticky={false}>
              <span className="font-medium text-ink-700">{t(`audit.kinds.${kind}`)}</span>
              <span className="flex items-center gap-3">
                <span className="num">{t('common.total', { n: fmtNumber(q.data.meta.total) })}</span>
                <Pager meta={q.data.meta} onChange={setPage} disabled={q.isFetching} />
              </span>
            </PaneToolbar>
            {/* Horizontal scroll only on narrow screens, so the header stays sticky on desktop. */}
            <div className={cn('overflow-x-auto lg:overflow-visible', q.isPlaceholderData && 'opacity-60')}>
              <table className="data-table w-full bg-surface text-[13.5px]">
                <thead className="sticky top-0 z-10 bg-surface/95 text-xs text-ink-500 backdrop-blur-md">
                  <tr>
                    {cols.map((c) => (
                      <th key={c} className={cn('whitespace-nowrap py-2.5 text-start font-medium shadow-[inset_0_-1px_0_var(--color-line)]', CELL)}>{t(`audit.cols.${c}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-b border-line">
                  {q.data.data.map((e) => {
                    const who = actor(e.actor_type, e.actor_id);
                    return (
                      <tr key={e.id} className="align-top transition-colors hover:bg-ink-100/40">
                        <td className={cn('num whitespace-nowrap py-3 text-xs text-ink-500', CELL)}>{fmtDateTime(e.occurred_at)}</td>
                        <td className={cn('whitespace-nowrap py-3', CELL)}>
                          <span className="flex items-center gap-2 font-medium text-ink-950"><Avatar name={who} size="xs" /><bdi>{who}</bdi></span>
                        </td>
                        {'event_type' in e ? (
                          <>
                            <td className={cn('py-3', CELL)}><Code>{e.event_type}</Code></td>
                            <td className={cn('py-3', CELL)}><Target type={e.target_type} id={e.target_id} /></td>
                            <td className={cn('py-3', CELL)}><Change entry={e} /></td>
                          </>
                        ) : (
                          <>
                            <td className={cn('py-3', CELL)}><Target type={e.target_type} id={e.target_id} /></td>
                            <td className={cn('whitespace-nowrap py-3 text-ink-800', CELL)}>{t(`audit.fields.${e.field}`, { defaultValue: e.field })}</td>
                            <td className={cn('max-w-md py-3 text-ink-800', CELL)}><bdi>{e.purpose ?? '—'}</bdi></td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
    </div>
  );
}

function Code({ children }: { children: string }) {
  return <bdi dir="ltr" className="num rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-xs text-ink-700">{children}</bdi>;
}

function Target({ type, id }: { type: string | null; id: string | null }) {
  if (!type) return <span className="text-ink-400">—</span>;
  return (
    <span dir="ltr" className="num inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-700">
      <span className="font-medium">{type}</span><span className="text-ink-400" title={id ?? undefined}>{shortId(id)}</span>
    </span>
  );
}

const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** before → after per changed key; metadata when the event changed nothing. */
function Change({ entry }: { entry: AuditLogEntry }) {
  const keys = [...new Set([...Object.keys(entry.before_values), ...Object.keys(entry.after_values)])];
  if (!keys.length) {
    const meta = Object.entries(entry.metadata);
    if (!meta.length) return <span className="text-ink-400">—</span>;
    return (
      <span className="flex flex-wrap gap-1.5 text-xs" dir="ltr">
        {meta.map(([k, v]) => <span key={k} className="rounded-md bg-ink-100/70 px-1.5 py-0.5 text-ink-700"><span className="text-ink-500">{k}:</span> {show(v)}</span>)}
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1 text-xs" dir="ltr">
      {keys.map((k) => (
        <span key={k} className="inline-flex flex-wrap items-center gap-1.5">
          <span className="text-ink-500">{k}</span>
          <span className="rounded-md bg-red-100/60 px-1.5 py-0.5 text-red-700">{show(entry.before_values[k])}</span>
          <ArrowRight className="size-3 text-ink-400" aria-hidden />
          <span className="rounded-md bg-green-50 px-1.5 py-0.5 text-green-700">{show(entry.after_values[k])}</span>
        </span>
      ))}
    </span>
  );
}
