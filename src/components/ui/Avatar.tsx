import { User } from 'lucide-react';
import { cn } from '@/lib/cn';

const TONES = [
  'bg-brand-100 text-brand-700',
  'bg-ink-200 text-ink-800',
  'bg-sky-100 text-sky-700',
  'bg-green-100 text-green-700',
];

/**
 * Initials avatar with a stable, name-derived tint. The name may be missing (a customer who
 * skipped the name step): that shows a neutral person icon instead of initials.
 */
export function Avatar({ name, size = 'md', className }: { name: string | null | undefined; size?: 'xs' | 'sm' | 'md'; className?: string }) {
  const clean = name?.trim() ?? '';
  const parts = clean ? clean.split(/\s+/) : [];
  const initials = (parts[0]?.[0] ?? '') + (parts.length > 1 ? (parts[parts.length - 1]?.[0] ?? '') : '');
  const hash = [...clean].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  return (
    <span
      aria-hidden
      className={cn(
        'inline-grid shrink-0 select-none place-items-center rounded-full font-semibold uppercase',
        { xs: 'size-5 text-[9px]', sm: 'size-7 text-[11px]', md: 'size-9 text-[13px]' }[size],
        initials ? TONES[hash % TONES.length] : 'bg-ink-100 text-ink-400', className,
      )}
    >
      {initials || <User className="size-[58%]" />}
    </span>
  );
}
