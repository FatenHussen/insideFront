import type { ReactNode } from 'react';
import { ArrowLeft, type LucideIcon } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { GUTTER } from './Section';

/** Full-width page masthead; the icon tile is cut like the quarter circle in the logo. Tabs, when given, sit flush on its bottom edge. */
export function PageHeader({ title, subtitle, actions, meta, icon: Icon, tabs, back }: {
  title: string; subtitle?: string; actions?: ReactNode; meta?: ReactNode; icon?: LucideIcon; tabs?: ReactNode;
  /** Path of the list this page came from; shows "back to the list" above the title. */
  back?: string;
}) {
  const { t } = useTranslation();
  return (
    <header className="shrink-0 border-b border-line">
      {back && (
        <div className={cn('pt-4', GUTTER)}>
          <Link to={back} className="group inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-600 hover:text-ink-950">
            <ArrowLeft className="size-3.5 transition-transform group-hover:-translate-x-0.5 rtl:-scale-x-100 rtl:group-hover:translate-x-0.5" aria-hidden />{t('common.back')}
          </Link>
        </div>
      )}
      <div className={cn('flex flex-wrap items-center justify-between gap-x-6 gap-y-4', back ? 'pt-3' : 'pt-6', tabs ? 'pb-4' : 'pb-6', GUTTER)}>
        <div className="flex min-h-[52px] min-w-0 items-center gap-3.5">
          {Icon && (
            <span className="hidden size-12 shrink-0 place-items-center rounded-[10px] rounded-ee-[28px] bg-brand-500 pb-1 pe-1 text-night-950 sm:grid">
              <Icon className="size-5" aria-hidden />
            </span>
          )}
          <div className="min-w-0">
            <div className="flex items-center gap-2.5">
              <h1 className="truncate font-display text-[22px] font-semibold leading-snug text-ink-950 sm:text-[26px]">{title}</h1>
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
