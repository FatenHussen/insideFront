import { useEffect, useState, type ReactNode } from 'react';
import { Search } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';
import { GUTTER } from './Section';
import { inputClass } from './Dialog';

/** A row of list filters under the page header. */
export function FilterBar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('flex flex-wrap items-center gap-2 border-b border-line bg-surface py-3.5', GUTTER, className)}>{children}</div>;
}

/** Search box that reports its value after the user pauses typing (debounced). */
export function SearchInput({ value, onChange, placeholder, delay = 350, className }: {
  value: string; onChange: (v: string) => void; placeholder?: string; delay?: number; className?: string;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  useEffect(() => {
    if (text === value) return;
    const id = setTimeout(() => onChange(text), delay);
    return () => clearTimeout(id);
  }, [text, value, delay, onChange]);
  return (
    <div className={cn('relative w-full sm:w-64', className)}>
      <Search aria-hidden className="pointer-events-none absolute start-3 top-1/2 size-4 -translate-y-1/2 text-ink-400" />
      <input type="search" className={cn(inputClass, 'h-9 py-0 ps-9')} placeholder={placeholder ?? t('ui.search')} value={text}
        onChange={(e) => setText(e.target.value)} />
    </div>
  );
}

/** Compact select for a filter; the empty value means "all". */
export function FilterSelect<T extends string>({ value, onChange, options, allLabel, label, className }: {
  value: T | ''; onChange: (v: T | '') => void; options: { value: T; label: string }[]; allLabel?: string; label: string; className?: string;
}) {
  const { t } = useTranslation();
  return (
    <select aria-label={label} title={label} className={cn(inputClass, 'h-9 w-auto py-0 pe-8', className)} value={value} onChange={(e) => onChange(e.target.value as T | '')}>
      <option value="">{allLabel ?? `${label}: ${t('ui.all')}`}</option>
      {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
    </select>
  );
}
