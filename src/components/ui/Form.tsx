import type { InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { ApiError } from '@/api/errors';
import { cn } from '@/lib/cn';
import { inputClass } from './Dialog';

/** First 422 message for one of `fields` (the API may name nested fields like `items.0.name`). */
export function errorFor(error: unknown, ...fields: string[]): string | undefined {
  if (!(error instanceof ApiError)) return undefined;
  for (const f of fields) {
    const direct = error.field(f);
    if (direct) return direct;
    const nested = Object.entries(error.fieldErrors).find(([k]) => k.startsWith(`${f}.`))?.[1]?.[0];
    if (nested) return nested;
  }
  return undefined;
}

/**
 * The part of a failed mutation not shown next to a field: the message of a non-422 error,
 * or the 422 messages whose fields are not in `except` (fields the form renders itself).
 */
export function FormError({ error, except = [], className }: { error: unknown; except?: string[]; className?: string }) {
  if (!error) return null;
  let text: string;
  if (error instanceof ApiError) {
    const leftovers = Object.entries(error.fieldErrors)
      .filter(([k]) => !except.some((f) => k === f || k.startsWith(`${f}.`)))
      .flatMap(([, v]) => v);
    if (Object.keys(error.fieldErrors).length > 0 && leftovers.length === 0) return null;
    text = leftovers.length ? leftovers.join(' · ') : error.message;
  } else {
    text = error instanceof Error ? error.message : String(error);
  }
  return <p role="alert" className={cn('text-xs text-red-700', className)}>{text}</p>;
}

export function TextInput({ className, ...rest }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn(inputClass, className)} {...rest} />;
}

export function TextArea({ className, ...rest }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn(inputClass, 'min-h-24 resize-y', className)} {...rest} />;
}

export function Select({ className, children, ...rest }: SelectHTMLAttributes<HTMLSelectElement> & { children: ReactNode }) {
  return <select className={cn(inputClass, 'pe-8', className)} {...rest}>{children}</select>;
}

/** On/off switch with a label (e.g. `is_active`). */
export function Toggle({ checked, onChange, label, hint, disabled }: {
  checked: boolean; onChange: (v: boolean) => void; label: ReactNode; hint?: ReactNode; disabled?: boolean;
}) {
  return (
    <label className={cn('flex cursor-pointer items-start justify-between gap-4', disabled && 'cursor-not-allowed opacity-60')}>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-ink-800">{label}</span>
        {hint && <span className="mt-0.5 block text-xs text-ink-500">{hint}</span>}
      </span>
      <span className="relative mt-0.5 inline-flex shrink-0">
        <input type="checkbox" role="switch" className="peer sr-only" checked={checked} disabled={disabled} onChange={(e) => onChange(e.target.checked)} />
        <span aria-hidden className="h-5 w-9 rounded-full bg-ink-300 transition-colors peer-checked:bg-brand-500 peer-focus-visible:ring-[3px] peer-focus-visible:ring-brand-600/25" />
        <span aria-hidden className="absolute start-0.5 top-0.5 size-4 rounded-full bg-white shadow transition-transform peer-checked:translate-x-4 rtl:peer-checked:-translate-x-4" />
      </span>
    </label>
  );
}

/** Two-column responsive grid for form fields. */
export function FormGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid gap-4 sm:grid-cols-2', className)}>{children}</div>;
}
