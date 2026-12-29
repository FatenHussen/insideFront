import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { errorMessage } from '@/api/errors';

/**
 * Small form helpers for the Offices screens (packages, subscriptions, discounts, promotions,
 * document requirements). The server re-validates everything; these keep the obvious mistakes
 * from reaching it and shape the values the way the FormRequests expect.
 */

/** HTML `pattern` for a UUID (the API answers 422 to anything else). */
export const UUID_PATTERN = '[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}';
export const isUuid = (text: string) => new RegExp(`^${UUID_PATTERN}$`).test(text.trim());

/** A whole number within [min, max]. */
export function intIn(text: string, min: number, max: number): boolean {
  const s = text.trim();
  if (!/^\d+$/.test(s)) return false;
  const n = Number(s);
  return n >= min && n <= max;
}

/** "150.0000" → "150", "3.50" → "3.5": the API's fixed-scale decimals, as a person would type them. */
export function trimDecimal(value: string | null | undefined): string {
  if (!value) return '';
  return value.includes('.') ? value.replace(/0+$/, '').replace(/\.$/, '') : value;
}

/** Trimmed text, or null when empty (for `nullable` fields). */
export const orNull = (text: string): string | null => text.trim() || null;

/** A local calendar day as YYYY-MM-DD, `offsetDays` from `from` (a YYYY-MM-DD day) or from today. */
export function isoDay(offsetDays = 0, from?: string): string {
  const d = from && /^\d{4}-\d{2}-\d{2}$/.test(from) ? new Date(`${from}T00:00:00`) : new Date();
  d.setDate(d.getDate() + offsetDays);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** `value` once it has stopped changing for `ms` (search-as-you-type). */
export function useDebounced<T>(value: T, ms = 300): T {
  const [settled, setSettled] = useState(value);
  useEffect(() => {
    const id = setTimeout(() => setSettled(value), ms);
    return () => clearTimeout(id);
  }, [value, ms]);
  return settled;
}

/**
 * A labelled block for a control that holds several interactive parts (a search box and a
 * result list), where Field's <label> wrapper would be invalid.
 */
export function FieldGroup({ label, error, hint, children }: { label: string; error?: string; hint?: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className="space-y-1.5">
      <span className="block text-[13px] font-medium text-ink-800">{label}</span>
      {children}
      {error
        ? <span role="alert" className="block text-xs text-red-700">{error}</span>
        : hint && <span className="block text-xs text-ink-500">{hint}</span>}
    </div>
  );
}

/** Result list under a search box: loading, error, empty, or the rows. */
export function Suggestions({ loading, error, count, children }: { loading: boolean; error: unknown; count: number | undefined; children: ReactNode }) {
  const { t } = useTranslation();
  let body: ReactNode;
  if (error) body = <p className="px-3 py-2 text-xs text-red-700">{errorMessage(error)}</p>;
  else if (count === undefined) body = loading ? <p className="px-3 py-2 text-xs text-ink-500">{t('common.loading')}</p> : null;
  else if (count === 0) body = <p className="px-3 py-2 text-xs text-ink-500">{t('commerce.picker.noMatches')}</p>;
  else body = <ul className="divide-y divide-line">{children}</ul>;
  if (!body) return null;
  return <div className="max-h-56 overflow-y-auto rounded-[10px] border border-line bg-surface shadow-[var(--shadow-xs)]">{body}</div>;
}

export const suggestionClass =
  'flex w-full flex-col items-start gap-0.5 px-3 py-2 text-start text-[13px] transition-colors hover:bg-ink-100/60 focus-visible:bg-ink-100/60 focus-visible:outline-none';

/** The chosen item, with a button to pick another. */
export function Picked({ children, onChange }: { children: ReactNode; onChange: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex items-center justify-between gap-3 rounded-[10px] border border-line-strong bg-surface px-3 py-1.5 text-[13.5px]">
      <span className="min-w-0 truncate font-medium text-ink-950">{children}</span>
      <button type="button" onClick={onChange} className="shrink-0 rounded-md px-2 py-1 text-[13px] font-medium text-brand-700 hover:bg-ink-100">
        {t('commerce.picker.change')}
      </button>
    </div>
  );
}
