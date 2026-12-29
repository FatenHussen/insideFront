import { useEffect, useRef, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/** Native <dialog>: focus trap, Esc and backdrop for free, accessible by default. */
const widths = { md: 'w-[min(520px,calc(100vw-32px))]', lg: 'w-[min(720px,calc(100vw-32px))]', xl: 'w-[min(960px,calc(100vw-32px))]' };

export function Dialog({ open, onClose, title, description, children, footer, size = 'md' }: {
  open: boolean; onClose: () => void; title: string; description?: string; children: ReactNode; footer?: ReactNode;
  /** md 520px (default) · lg 720px · xl 960px. Long forms scroll inside the dialog. */
  size?: keyof typeof widths;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const { t } = useTranslation();

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (open && !el.open) el.showModal();
    if (!open && el.open) el.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => { if (e.target === ref.current) onClose(); }}
      className={cn('m-auto max-h-[calc(100dvh-32px)] overflow-hidden rounded-[18px] border border-line bg-raised p-0 text-ink-900 shadow-[var(--shadow-pop)] open:flex open:flex-col', widths[size])}
    >
      <div className="flex items-start justify-between gap-4 px-6 pb-2 pt-5">
        <div>
          <h2 className="text-[16px] font-semibold text-ink-950">{title}</h2>
          {description && <p className="mt-1 text-[13px] text-ink-500">{description}</p>}
        </div>
        <button type="button" onClick={onClose} aria-label={t('common.close')}
          className="-me-2 -mt-1 rounded-lg p-1.5 text-ink-400 transition-colors hover:bg-ink-100 hover:text-ink-900">
          <X className="size-4" />
        </button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto px-6 pb-5 pt-2">{children}</div>
      {footer && <div className="flex justify-end gap-2 border-t border-line bg-ink-100/40 px-6 py-3.5">{footer}</div>}
    </dialog>
  );
}

export function Field({ label, error, hint, children, className }: { label: string; error?: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="block text-[13px] font-medium text-ink-800">{label}</span>
      {children}
      {error
        ? <span role="alert" className="block text-xs text-red-700">{error}</span>
        : hint && <span className="block text-xs text-ink-500">{hint}</span>}
    </label>
  );
}

export const inputClass = cn(
  'block w-full rounded-[10px] border border-line-strong bg-surface px-3 py-2 text-[13.5px] text-ink-950 shadow-[var(--shadow-xs)]',
  'placeholder:text-ink-400 transition-[border-color,box-shadow] duration-150 hover:border-ink-300',
  'focus:border-brand-600 focus:outline-none focus:ring-[3px] focus:ring-brand-600/15',
  'disabled:cursor-not-allowed disabled:bg-ink-100 disabled:text-ink-500',
);
