import { useEffect, useRef, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { CheckCircle2, Clock } from 'lucide-react';
import type { ReviewQueue } from '@/domain/types';
import type { Permission } from '@/domain/rbac';
import { Banner } from '@/components/ui/Section';
import { fmtRelative } from '@/lib/format';
import { cn } from '@/lib/cn';

export const QUEUES: ReviewQueue[] = ['new', 'edited', 'duplicate', 'reported', 'offices'];

/** The permission each queue's endpoint requires (GET /reviews…, /organizations/verifications). */
export const QUEUE_PERMISSION: Record<ReviewQueue, Permission> = {
  new: 'listings.review', edited: 'listings.review', duplicate: 'listings.review',
  reported: 'listing_reports.manage', offices: 'organizations.review',
};

/** Wait-time thresholds (hours) behind the ageing colours. Placeholder until the review SLA is fixed. */
export const SLA = { warn: 4, breach: 12 };
export type Sla = 'ok' | 'warn' | 'breach';
export const slaOf = (iso: string): Sla => {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  return h >= SLA.breach ? 'breach' : h >= SLA.warn ? 'warn' : 'ok';
};

export const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

/** UUIDs are long; the first block is enough to tell items apart on screen. */
export const shortId = (id: string) => id.slice(0, 8);

/** Readers for the revision payload, whose values are untyped (the API sends some numbers as strings). */
export const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
export const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : undefined);

/** A listing needs 3 to 20 photos to be published. */
export const photosInRange = (n: number) => n >= 3 && n <= 20;

/** The "decision recorded" confirmation, carried across the navigation in history state. */
export type Decided = { labelKey: string; reference: string; advanced: boolean };

/**
 * Single-key shortcuts. Matched on `e.code` (the physical key) so they work on the Arabic
 * layout too; ignored while typing or while a dialog is open.
 */
export function useShortcuts(map: Record<string, () => void>) {
  const ref = useRef(map);
  useEffect(() => { ref.current = map; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || e.altKey || e.shiftKey || el?.isContentEditable) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? '') || document.querySelector('dialog[open]')) return;
      const fn = ref.current[`${e.metaKey || e.ctrlKey ? 'Mod+' : ''}${e.code}`];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

export function useDecidedFlash() {
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState<Decided | null>(() => (location.state as { decided?: Decided } | null)?.decided ?? null);
  useEffect(() => {
    if (!flash) return;
    // Drop it from history so a reload doesn't replay it.
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(timer);
  }, [flash]); // eslint-disable-line react-hooks/exhaustive-deps
  return flash;
}

export function DecidedBanner({ flash }: { flash: Decided | null }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite">
      {flash && (
        <Banner tone="green" compact icon={<CheckCircle2 />}>
          {t(flash.labelKey)} · <bdi className="num">{flash.reference}</bdi>
          {flash.advanced && <span className="font-normal opacity-80"> — {t('review.nextOpened')}</span>}
        </Banner>
      )}
    </div>
  );
}

export function Age({ iso, className }: { iso: string; className?: string }) {
  const { t } = useTranslation();
  const sla = slaOf(iso);
  const hint = sla === 'ok' ? undefined : t(sla === 'warn' ? 'review.slaWarn' : 'review.slaBreach');
  return (
    <span title={hint} className={cn(
      'num inline-flex items-center gap-1.5 whitespace-nowrap',
      { ok: 'text-ink-500', warn: 'text-amber-700', breach: 'font-medium text-red-700' }[sla], className,
    )}>
      {sla === 'ok' ? <Clock className="size-3.5 text-ink-400" aria-hidden /> : <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      <bdi>{fmtRelative(iso)}</bdi>
      {hint && <span className="sr-only"> — {hint}</span>}
    </span>
  );
}

export function Kbd({ children, onBrand }: { children: ReactNode; onBrand?: boolean }) {
  return (
    <kbd dir="ltr" className={cn(
      'ms-1 hidden h-5 min-w-5 place-items-center rounded-[5px] px-1 font-sans text-[10.5px] font-medium leading-none lg:inline-grid',
      onBrand ? 'bg-night-950/10 text-night-950' : 'border border-line-strong bg-paper text-ink-500',
    )}>{children}</kbd>
  );
}

export function Shortcut({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="flex gap-1">{keys.map((k) => (
        <kbd key={k} dir="ltr" className="inline-grid h-5 min-w-5 place-items-center rounded-[5px] border border-line-strong bg-paper px-1 font-sans text-[10.5px] font-medium leading-none text-ink-500">{k}</kbd>
      ))}</dd>
    </div>
  );
}

export function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className="grid size-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4">
      {children}
    </button>
  );
}
