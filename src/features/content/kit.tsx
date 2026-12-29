/** Small building blocks shared by the content screens (tabs, back link, checkbox groups, debounce). */
import { useEffect, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { TabLinks } from '@/components/ui/Tabs';
import { GUTTER } from '@/components/ui/Section';
import type { Tone } from '@/components/ui/Badge';
import type { BannerStatus, CampaignStatus } from '@/api/modules/content';
import { errorFor } from '@/components/ui/Form';
import { cn } from '@/lib/cn';

/** `t` as the screens pass it around. */
export type Translate = (key: string) => string;

export const LANGS = ['ar', 'en'] as const;
export type Lang = (typeof LANGS)[number];

/** "العنوان (عربي)": a field label with the language of its text. */
export const langLabel = (t: Translate, label: string, lang: Lang) => `${label} (${t(`content.screens.lang.${lang}`)})`;

/** Text direction and language attributes for an input holding `lang` text. */
export const langProps = (lang: Lang) => ({ dir: lang === 'ar' ? 'rtl' : 'ltr', lang }) as const;

export function contentTabs(t: Translate, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'content.view') ? [
      { to: '/content', label: t('content.tabs.banners'), end: true },
      { to: '/content/screens', label: t('content.tabs.screens') },
      { to: '/content/faqs', label: t('content.tabs.faqs') },
      { to: '/content/legal', label: t('content.tabs.legal') },
    ] : []),
    ...(can(permissions, 'campaigns.view') ? [{ to: '/content/campaigns', label: t('content.tabs.campaigns') }] : []),
  ];
}

export function ContentTabs() {
  const { t } = useTranslation();
  return <TabLinks items={contentTabs(t, usePermissions())} />;
}

export function BackLink({ to }: { to: string }) {
  const { t } = useTranslation();
  return (
    <div className={cn('py-6', GUTTER)}>
      <Link to={to} className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900">
        <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('common.back')}
      </Link>
    </div>
  );
}

export const bannerTone: Record<BannerStatus, Tone> = { live: 'green', scheduled: 'sky', inactive: 'neutral', expired: 'amber' };
export const campaignTone: Record<CampaignStatus, Tone> = { draft: 'neutral', scheduled: 'sky', sending: 'amber', sent: 'green', cancelled: 'red' };

/** `value` once it has stopped changing for `ms` (live previews that call the API). */
export function useDebounced<T>(value: T, ms = 400): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/** A labelled group of inputs (checkboxes, radios), with the 422 message under it. */
export function FieldGroup({ label, hint, error, aside, children, className }: {
  label: string; hint?: string; error?: string; aside?: ReactNode; children: ReactNode; className?: string;
}) {
  return (
    <fieldset className={cn('min-w-0 space-y-1.5', className)}>
      <div className="flex items-center justify-between gap-3">
        <legend className="text-[13px] font-medium text-ink-800">{label}</legend>
        {aside}
      </div>
      {children}
      {error
        ? <span role="alert" className="block text-xs text-red-700">{error}</span>
        : hint && <span className="block text-xs text-ink-500">{hint}</span>}
    </fieldset>
  );
}

/** Toggle chips for a short fixed set (account types, languages). */
export function CheckChips<T extends string>({ options, value, onChange, disabled }: {
  options: { value: T; label: string }[]; value: readonly T[]; onChange: (next: T[]) => void; disabled?: boolean;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((o) => {
        const on = value.includes(o.value);
        return (
          <label key={o.value} className={cn(
            'inline-flex h-8 cursor-pointer select-none items-center gap-2 rounded-full border px-3 text-[13px] transition-colors',
            on ? 'border-brand-500 bg-brand-50 text-brand-700' : 'border-line-strong bg-surface text-ink-700 hover:border-ink-300',
            disabled && 'cursor-not-allowed opacity-60',
          )}>
            <input type="checkbox" className="accent-brand-500" checked={on} disabled={disabled}
              onChange={(e) => onChange(e.target.checked ? [...value, o.value] : value.filter((v) => v !== o.value))} />
            {o.label}
          </label>
        );
      })}
    </div>
  );
}

export interface CheckListItem { id: string; label: string; depth?: number }

/** Scrollable checkbox list for a catalog; once `max` are ticked the rest are disabled. */
export function CheckList({ items, value, onChange, max, disabled, loading, label }: {
  items: CheckListItem[]; value: readonly string[]; onChange: (next: string[]) => void; max?: number; disabled?: boolean; loading?: boolean; label: string;
}) {
  const { t } = useTranslation();
  const full = max !== undefined && value.length >= max;
  return (
    <div role="group" aria-label={label} className="max-h-44 overflow-y-auto rounded-[10px] border border-line-strong bg-surface p-1.5">
      {loading && <p className="px-2 py-1.5 text-xs text-ink-500">{t('common.loading')}</p>}
      {!loading && items.length === 0 && <p className="px-2 py-1.5 text-xs text-ink-500">{t('common.empty')}</p>}
      {items.map((item) => {
        const on = value.includes(item.id);
        const off = disabled || (full && !on);
        return (
          <label key={item.id} style={{ paddingInlineStart: `${0.5 + (item.depth ?? 0) * 1.25}rem` }}
            className={cn('flex cursor-pointer items-center gap-2 rounded-md py-1.5 pe-2 text-[13px] text-ink-800 hover:bg-ink-100/60', off && 'cursor-not-allowed opacity-50')}>
            <input type="checkbox" className="accent-brand-500" checked={on} disabled={off}
              onChange={(e) => onChange(e.target.checked ? [...value, item.id] : value.filter((v) => v !== item.id))} />
            <span className="min-w-0 truncate">{item.label}</span>
          </label>
        );
      })}
    </div>
  );
}

/** "3 / 50" counter for a limited selection. */
export function SelectionCount({ n, max }: { n: number; max?: number }) {
  return <span className="num text-xs text-ink-500">{max === undefined ? n : `${n} / ${max}`}</span>;
}

/** The 422 message of a field shown by a control that has no error slot (a Toggle). */
export function ToggleError({ error, field }: { error: unknown; field: string }) {
  const message = errorFor(error, field);
  return message ? <span role="alert" className="mt-1 block text-xs text-red-700">{message}</span> : null;
}
