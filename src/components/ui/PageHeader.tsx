import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { GUTTER } from './Section';

/** Full-width page masthead. Tabs, when given, sit flush on its bottom edge. */
export function PageHeader({ title, subtitle, actions, meta, icon: Icon, tabs }: {
  title: string; subtitle?: string; actions?: ReactNode; meta?: ReactNode; icon?: LucideIcon; tabs?: ReactNode;
}) {
  return (
    <header className="shrink-0 border-b border-line bg-surface">
      <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-4 pt-5', tabs ? 'pb-3.5' : 'pb-5', GUTTER)}>
        <div className="flex min-w-0 items-center gap-3.5">
          {Icon && (
            <span className="hidden size-11 shrink-0 place-items-center rounded-xl border border-line bg-paper text-ink-800 shadow-[var(--shadow-xs)] sm:grid">
              <Icon className="size-[18px]" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate text-[22px] font-semibold leading-tight tracking-tight text-ink-950 sm:text-[24px]">{title}</h1>
              {meta}
            </div>
            {subtitle && <p className="mt-1 max-w-2xl text-[13px] leading-relaxed text-ink-500">{subtitle}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
      {tabs && <div className={GUTTER}>{tabs}</div>}
    </header>
  );
}
