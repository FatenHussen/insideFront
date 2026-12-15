import type { ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CheckCircle2 } from 'lucide-react';
import { api } from '@/api';
import type { Paginated } from '@/domain/types';
import { CELL, PaneFill, PaneToolbar } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Empty, ErrorState, SkeletonList } from '@/components/ui/States';
import { cn } from '@/lib/cn';
import { Age, shortId } from './shared';

/** GET /reviews/reports: open reports, oldest first. Read-only here; the reporter's identity is never shown. */
export function ReportsTable() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['review', 'reported'], queryFn: () => api.review.reports(), refetchInterval: 60_000 });
  return (
    <ReadOnlyTable query={q} cols={[t('review.cols.reason'), t('review.cols.listing'), t('review.cols.waiting')]}
      row={(r) => [
        <div key="reason">
          <div className="font-medium text-ink-950">{t(`review.reportReasons.${r.reason}`, { defaultValue: r.reason })}</div>
          {r.description && <p className="mt-0.5 line-clamp-2 text-xs text-ink-500">{r.description}</p>}
        </div>,
        <bdi key="listing" className="num text-ink-700">{shortId(r.listing_id)}</bdi>,
        <Age key="age" iso={r.created_at} />,
      ]} />
  );
}

/** GET /reviews/duplicates: open duplicate candidates, most similar first. Read-only here. */
export function DuplicatesTable() {
  const { t } = useTranslation();
  const q = useQuery({ queryKey: ['review', 'duplicate'], queryFn: () => api.review.duplicates(), refetchInterval: 60_000 });
  return (
    <ReadOnlyTable query={q} cols={[t('review.cols.listing'), t('review.cols.similarTo'), t('review.cols.similarity')]}
      row={(d) => [
        <bdi key="listing" className="num font-medium text-ink-950">{shortId(d.listing_id)}</bdi>,
        <bdi key="similar" className="num text-ink-700">{shortId(d.similar_listing_id)}</bdi>,
        <Badge key="score" tone={d.score >= 0.9 ? 'red' : 'amber'}><span className="num">{Math.round(d.score * 100)}%</span></Badge>,
      ]} />
  );
}

function ReadOnlyTable<T extends { id: string }>({ query, cols, row }: {
  query: { isPending: boolean; isError: boolean; error: unknown; data?: Paginated<T>; refetch: () => unknown };
  cols: string[];
  row: (item: T) => ReactNode[];
}) {
  const { t } = useTranslation();
  if (query.isPending) return <SkeletonList rows={5} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;
  const items = query.data?.data ?? [];
  if (items.length === 0) {
    return <PaneFill className="min-h-[420px]"><Empty icon={<CheckCircle2 />} message={t('review.queueClear')} description={t('review.queueClearHint')} /></PaneFill>;
  }
  return (
    <div className="flex flex-1 flex-col">
      <PaneToolbar>
        <span className="num font-medium text-ink-700">{t('review.inQueue', { n: query.data!.meta.total })}</span>
        <span>{t('review.readOnlyQueue')}</span>
      </PaneToolbar>
      <div className="overflow-x-auto">
        <table className="w-full text-[13.5px]">
          <thead className="border-b border-line text-[11.5px] text-ink-500">
            <tr>{cols.map((c) => <th key={c} className={cn(CELL, 'py-2.5 text-start font-medium')}>{c}</th>)}</tr>
          </thead>
          <tbody className="divide-y divide-line border-b border-line">
            {items.map((item) => (
              <tr key={item.id}>{row(item).map((cell, i) => <td key={i} className={cn(CELL, 'py-3.5 align-top')}>{cell}</td>)}</tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
