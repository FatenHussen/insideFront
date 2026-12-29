import type { ReactNode } from 'react';
import { cn } from '@/lib/cn';

export type Tone = 'neutral' | 'brand' | 'green' | 'amber' | 'red' | 'sky' | 'ink';

const tones: Record<Tone, string> = {
  neutral: 'bg-ink-100 text-ink-700 ring-ink-300/40',
  brand: 'bg-brand-50 text-brand-700 ring-brand-500/25',
  green: 'bg-green-50 text-green-700 ring-green-600/20',
  amber: 'bg-amber-100/70 text-amber-700 ring-amber-700/20',
  red: 'bg-red-100/70 text-red-700 ring-red-700/20',
  sky: 'bg-sky-100/70 text-sky-700 ring-sky-700/20',
  ink: 'bg-ink-950 text-paper ring-transparent',
};
const dots: Record<Tone, string> = {
  neutral: 'bg-ink-400', brand: 'bg-brand-500', green: 'bg-green-600', amber: 'bg-amber-500', red: 'bg-red-500', sky: 'bg-sky-500', ink: 'bg-paper',
};

export function Badge({ tone = 'neutral', dot, children, className }: { tone?: Tone; dot?: boolean; children: ReactNode; className?: string }) {
  return (
    <span className={cn(
      'inline-flex h-[22px] items-center gap-1.5 whitespace-nowrap rounded-full px-2 text-[11.5px] font-medium ring-1 ring-inset',
      tones[tone], className,
    )}>
      {dot && <span className={cn('size-1.5 rounded-full', dots[tone])} aria-hidden />}
      {children}
    </span>
  );
}
