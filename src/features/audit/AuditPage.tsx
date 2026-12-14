import { Navigate, useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Lock, ScrollText } from 'lucide-react';
import { api } from '@/api';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { CELL, PaneToolbar } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Empty, ErrorState, SkeletonList } from '@/components/ui/States';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

type Kind = 'action' | 'access';

/** Read-only by design: the UI offers no edit or delete affordance (FR-ADM-12 م.ق-3). */
export function AuditPage() {
  const { kind } = useParams<{ kind: Kind }>();
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['audit', kind], queryFn: () => api.audit.list({ kind: kind! }), enabled: kind === 'action' || kind === 'access' });
  if (kind !== 'action' && kind !== 'access') return <Navigate to="/audit/action" replace />;

  const cols = ['at', 'actor', 'action', 'subject', ...(kind === 'action' ? ['change'] as const : [])] as const;

  return (
    <>
      <PageHeader
        icon={ScrollText}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        meta={<Badge tone="neutral"><Lock className="size-3" aria-hidden />{t('audit.readOnly')}</Badge>}
        tabs={<TabLinks items={(['action', 'access'] as const).map((k) => ({ to: `/audit/${k}`, label: t(`audit.kinds.${k}`) }))} />}
      />

      <div className="flex flex-1 flex-col">
        {q.isPending ? <SkeletonList rows={10} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
          !q.data.data.length ? <Empty icon={<ScrollText />} className="flex-1" /> : (
            <>
              <PaneToolbar sticky={false}>
                <span className="font-medium text-ink-700">{t(`audit.kinds.${kind}`)}</span>
                <span className="num">{t('common.total', { n: q.data.data.length })}</span>
              </PaneToolbar>
              {/* Horizontal scroll only on narrow screens, so the header stays sticky on desktop. */}
              <div className="overflow-x-auto lg:overflow-visible">
                <table className="w-full text-[13.5px]">
                  <thead className="sticky top-0 z-10 bg-surface/95 text-xs text-ink-500 backdrop-blur-md">
                    <tr>
                      {cols.map((c) => (
                        <th key={c} className={cn('whitespace-nowrap py-2.5 text-start font-medium shadow-[inset_0_-1px_0_var(--color-line)]', CELL)}>{t(`audit.cols.${c}`)}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line border-b border-line">
                    {q.data.data.map((e) => (
                      <tr key={e.id} className="transition-colors hover:bg-ink-100/40">
                        <td className={cn('num whitespace-nowrap py-3 text-xs text-ink-500', CELL)}>{fmtDateTime(e.at)}</td>
                        <td className={cn('whitespace-nowrap py-3', CELL)}>
                          <span className="flex items-center gap-2 font-medium text-ink-950"><Avatar name={e.actor} size="xs" />{e.actor}</span>
                        </td>
                        <td className={cn('py-3 text-ink-800', CELL)}>{e.action}</td>
                        <td className={cn('num py-3', CELL)}><bdi className="rounded-md bg-ink-100 px-1.5 py-0.5 text-xs font-medium text-ink-700">{e.subject}</bdi></td>
                        {kind === 'action' && (
                          <td className={cn('py-3', CELL)}>
                            <span className="inline-flex flex-wrap items-center gap-1.5 text-xs">
                              <span className="rounded-md bg-red-100/60 px-1.5 py-0.5 text-red-700">{e.before ?? '—'}</span>
                              <ArrowRight className="size-3 text-ink-400 rtl:-scale-x-100" aria-hidden />
                              <span className="rounded-md bg-green-50 px-1.5 py-0.5 text-green-700">{e.after ?? '—'}</span>
                            </span>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
      </div>
    </>
  );
}
