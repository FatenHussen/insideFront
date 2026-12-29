import type { ReactNode } from 'react';
import { AlertTriangle, Inbox, Loader2, RotateCw } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';
import { Button } from './Button';
import { cn } from '@/lib/cn';

export function Loading({ label }: { label?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" className="flex items-center justify-center gap-2.5 py-16 text-[13px] text-ink-500">
      <Loader2 className="size-4 animate-spin text-brand-600" aria-hidden />
      <span>{label ?? t('common.loading')}</span>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) {
  return <div aria-hidden className={cn('animate-shimmer rounded-md bg-ink-100', className)} />;
}

/** Placeholder rows for list-like content while it loads. */
export function SkeletonList({ rows = 6, className }: { rows?: number; className?: string }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-label={t('common.loading')} className={cn('divide-y divide-line', className)}>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="flex items-center gap-3 px-5 py-4">
          <Skeleton className="size-8 shrink-0 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className={cn('h-3', i % 3 === 0 ? 'w-3/5' : i % 3 === 1 ? 'w-1/2' : 'w-2/3')} />
            <Skeleton className="h-2.5 w-2/5" />
          </div>
          <Skeleton className="h-5 w-16 rounded-md" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ message, description, icon, className }: { message?: string; description?: string; icon?: ReactNode; className?: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('flex flex-col items-center justify-center gap-3 px-6 py-16 text-center', className)}>
      <div className="relative grid size-14 place-items-center rounded-2xl border border-line bg-surface text-ink-400 shadow-[var(--shadow-card)] [&_svg]:size-5">
        {icon ?? <Inbox />}
      </div>
      <div className="space-y-1">
        <p className="text-[13.5px] font-medium text-ink-900">{message ?? t('common.empty')}</p>
        {description && <p className="max-w-xs text-[13px] text-ink-500">{description}</p>}
      </div>
    </div>
  );
}

export function ErrorState({ error, onRetry }: { error: unknown; onRetry?: () => void }) {
  const { t } = useTranslation();
  return (
    <div role="alert" className="flex flex-col items-center gap-3 px-6 py-16 text-center">
      <div className="grid size-12 place-items-center rounded-xl bg-red-100/70 text-red-700"><AlertTriangle className="size-5" aria-hidden /></div>
      <div className="space-y-1">
        <p className="text-[13.5px] font-medium text-ink-900">{t('common.error')}</p>
        <p className="max-w-sm text-[13px] text-ink-500">{errorMessage(error)}</p>
      </div>
      {onRetry && <Button size="sm" onClick={onRetry}><RotateCw />{t('common.retry')}</Button>}
    </div>
  );
}
