import { ChevronLeft, ChevronRight } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { fmtNumber } from '@/lib/format';
import type { Paginated } from '@/domain/types';

/** Previous / next for one paginated list; renders nothing for a single page. */
export function Pager({ meta, onChange, disabled }: { meta: Paginated<unknown>['meta']; onChange: (page: number) => void; disabled?: boolean }) {
  const { t } = useTranslation();
  if (meta.last_page <= 1) return null;
  const btn = 'grid size-7 place-items-center rounded-md text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-40';
  return (
    <div className="flex items-center gap-1">
      <button type="button" className={btn} aria-label={t('common.prevPage')} disabled={disabled || meta.current_page <= 1} onClick={() => onChange(meta.current_page - 1)}>
        <ChevronRight className="size-4 ltr:-scale-x-100" aria-hidden />
      </button>
      <span className="num whitespace-nowrap text-xs text-ink-500">
        {t('common.pageOf', { page: fmtNumber(meta.current_page), last: fmtNumber(meta.last_page) })}
      </span>
      <button type="button" className={btn} aria-label={t('common.nextPage')} disabled={disabled || meta.current_page >= meta.last_page} onClick={() => onChange(meta.current_page + 1)}>
        <ChevronLeft className="size-4 ltr:-scale-x-100" aria-hidden />
      </button>
    </div>
  );
}
