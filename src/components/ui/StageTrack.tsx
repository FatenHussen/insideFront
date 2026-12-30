import { Check } from 'lucide-react';
import { cn } from '@/lib/cn';
import { GUTTER } from './Section';

/** Where a record stands in its ordered path. The line fills up to the current step. */
export function StageTrack({ steps, current, label }: { steps: { key: string; label: string }[]; current: string; label: string }) {
  const at = steps.findIndex((s) => s.key === current);
  if (at < 0) return null;
  return (
    <div className={cn('overflow-x-auto border-b border-line py-6 [scrollbar-width:none]', GUTTER)}>
      <ol aria-label={label} className="flex sm:min-w-[480px]">
        {steps.map((s, i) => {
          const done = i < at || (i === at && at === steps.length - 1);
          return (
            <li key={s.key} aria-current={i === at ? 'step' : undefined} className={cn('relative flex-1 last:flex-none', i === at && 'font-semibold')}>
              {i < steps.length - 1 && (
                <span aria-hidden className="absolute inset-x-0 top-[13px] h-0.5 bg-ink-200">
                  {i < at && <span className="grow-bar block h-full bg-brand-500" style={{ animationDelay: `${i * 0.12}s` }} />}
                </span>
              )}
              <span aria-hidden className={cn(
                'relative grid size-7 place-items-center rounded-full text-xs font-semibold ring-4 ring-surface',
                done ? 'bg-brand-500 text-night-950' : i === at ? 'bg-ink-900 text-surface' : 'bg-ink-100 text-ink-500',
              )}>
                {done ? <Check className="size-3.5" strokeWidth={3} /> : <span className="num">{i + 1}</span>}
              </span>
              <span className={cn('mt-2 block pe-1.5 text-[11.5px] leading-snug sm:whitespace-nowrap sm:pe-4 sm:text-[13px]', i <= at ? 'text-ink-950' : 'text-ink-500')}>{s.label}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
