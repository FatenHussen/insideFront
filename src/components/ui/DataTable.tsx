import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import type { Paginated } from '@/domain/types';
import { cn } from '@/lib/cn';
import { CELL, PaneFill, PaneToolbar } from './Section';
import { Empty, ErrorState, SkeletonList } from './States';
import { Pager } from './Pager';

export interface Column<T> {
  key: string;
  header: ReactNode;
  cell: (row: T) => ReactNode;
  /** Extra classes for both the header and the body cells (e.g. 'w-32', 'text-end', 'hidden md:table-cell'). */
  className?: string;
}

/** What a TanStack query gives the table (the result object fits as-is). */
export interface TableQuery<T> {
  isPending: boolean;
  isError: boolean;
  isFetching?: boolean;
  error: unknown;
  data?: Paginated<T> | T[];
  refetch: () => unknown;
}

/**
 * The standard full-bleed list: loading skeleton, error with retry, empty state, a toolbar
 * with the total, hairline rows, and prev/next paging for paginated data. Rows become
 * buttons when `onRowClick` is given; `selected` highlights the row open in a detail pane.
 */
export function DataTable<T>({
  query, columns, rowKey, onRowClick, selected, empty, emptyHint, emptyIcon, toolbarStart, toolbarEnd, onPage, hideToolbar, className,
}: {
  query: TableQuery<T>;
  columns: Column<T>[];
  rowKey: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  selected?: string | number | null;
  empty?: string;
  emptyHint?: string;
  emptyIcon?: ReactNode;
  /** Replaces the "N total" text at the start of the toolbar. */
  toolbarStart?: ReactNode;
  toolbarEnd?: ReactNode;
  /** Page change for paginated data; without it the pager is hidden. */
  onPage?: (page: number) => void;
  hideToolbar?: boolean;
  className?: string;
}) {
  const { t } = useTranslation();
  if (query.isPending) return <SkeletonList rows={6} />;
  if (query.isError) return <ErrorState error={query.error} onRetry={() => query.refetch()} />;

  const page = Array.isArray(query.data) ? undefined : query.data;
  const rows = Array.isArray(query.data) ? query.data : query.data?.data ?? [];
  const total = page?.meta.total ?? rows.length;

  return (
    <div className={cn('flex min-w-0 flex-1 flex-col', className)}>
      {!hideToolbar && (
        <PaneToolbar sticky={false}>
          <span className="num font-medium text-ink-700">{toolbarStart ?? t('common.total', { n: total })}</span>
          <div className="flex items-center gap-3">
            {toolbarEnd}
            {page && onPage && <Pager meta={page.meta} onChange={onPage} disabled={query.isFetching} />}
          </div>
        </PaneToolbar>
      )}
      {rows.length === 0 ? (
        <PaneFill className="min-h-[320px]"><Empty icon={emptyIcon} message={empty} description={emptyHint} /></PaneFill>
      ) : (
        <div className="overflow-x-auto bg-surface">
          <table className="data-table stack-table w-full text-[13.5px]">
            <thead className="border-b border-line text-[11.5px] text-ink-500">
              <tr>{columns.map((c) => <th key={c.key} scope="col" className={cn(CELL, 'whitespace-nowrap py-3 text-start font-medium', c.className)}>{c.header}</th>)}</tr>
            </thead>
            <tbody className={cn('rows-in divide-y divide-line border-b border-line transition-opacity', query.isFetching && 'opacity-70')}>
              {rows.map((row) => {
                const key = rowKey(row);
                const isSelected = selected !== undefined && selected !== null && String(selected) === String(key);
                return (
                  <tr key={key}
                    onClick={onRowClick ? () => onRowClick(row) : undefined}
                    onKeyDown={onRowClick ? (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onRowClick(row); } } : undefined}
                    tabIndex={onRowClick ? 0 : undefined}
                    aria-selected={onRowClick ? isSelected : undefined}
                    className={cn(
                      'bg-surface',
                      onRowClick && 'cursor-pointer outline-none transition-colors hover:bg-paper focus-visible:bg-paper focus-visible:shadow-[inset_0_0_0_2px_var(--color-brand-500)]',
                      isSelected && 'bg-brand-50/70 hover:bg-brand-50',
                    )}>
                    {columns.map((c) => <td key={c.key} data-label={typeof c.header === 'string' && c.header ? c.header : undefined} className={cn(CELL, 'py-3.5 align-middle', c.className)}>{c.cell(row)}</td>)}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {page && onPage && page.meta.last_page > 1 && (
        <div className="flex justify-end border-b border-line py-2 pe-5"><Pager meta={page.meta} onChange={onPage} disabled={query.isFetching} /></div>
      )}
    </div>
  );
}
