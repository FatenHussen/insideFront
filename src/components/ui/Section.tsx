import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '@/lib/cn';

/**
 * Full-bleed layout primitives. Pages are built edge to edge — regions are separated by
 * hairlines, never floated in boxes. Every region shares one horizontal gutter so text
 * lines up from the page header down to the last table row.
 */
export const GUTTER = 'px-5 sm:px-6 xl:px-8';
/** Table cell padding whose outer cells land on the page gutter. */
export const CELL = 'px-4 first:ps-5 last:pe-5 sm:first:ps-6 sm:last:pe-6 xl:first:ps-8 xl:last:pe-8';

/** A page that fills the viewport below the top bar, so its panes scroll independently. */
export function FitPage({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return <div className={cn('flex flex-col lg:h-[calc(100dvh-3.5rem)]', className)} {...rest} />;
}

/** Horizontal band of the page, divided from the next by a hairline. */
export function Section({ className, ...rest }: HTMLAttributes<HTMLElement>) {
  return <section className={cn('border-b border-line', className)} {...rest} />;
}

export function SectionHeader({ title, description, icon, aside, className }: {
  title: ReactNode; description?: ReactNode; icon?: ReactNode; aside?: ReactNode; className?: string;
}) {
  return (
    <div className={cn('flex items-center justify-between gap-4 pb-3 pt-5', GUTTER, className)}>
      <div className="flex min-w-0 items-center gap-2.5">
        {icon && <span className="shrink-0 text-ink-400 [&_svg]:size-4">{icon}</span>}
        <div className="min-w-0">
          <h2 className="truncate text-[13.5px] font-semibold text-ink-950">{title}</h2>
          {description && <p className="truncate text-xs text-ink-500">{description}</p>}
        </div>
      </div>
      {aside}
    </div>
  );
}

/** Decision bar pinned to the bottom of a scrolling pane. */
export function ActionBar({ className, ...rest }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'sticky bottom-0 z-10 flex flex-wrap items-center justify-end gap-2 border-t border-line bg-surface/90 py-3 backdrop-blur-md',
        GUTTER, className,
      )}
      {...rest}
    />
  );
}

/** Small heading row at the top of a list pane: what you are looking at, and how many. */
export function PaneToolbar({ children, sticky = true }: { children: ReactNode; sticky?: boolean }) {
  return (
    <div className={cn('flex h-10 shrink-0 items-center justify-between gap-3 border-b border-line bg-paper/90 text-xs text-ink-500 backdrop-blur-md', sticky && 'sticky top-0 z-10', GUTTER)}>
      {children}
    </div>
  );
}

/** Label/value row for detail panes (a property sheet, not a grid of boxes). */
export function Prop({ label, children, className }: { label: ReactNode; children: ReactNode; className?: string }) {
  return (
    <div className={cn('flex min-h-12 items-center justify-between gap-4 border-t border-line py-2.5', className)}>
      <dt className="shrink-0 text-[13px] text-ink-500">{label}</dt>
      <dd className="min-w-0 text-end text-[13.5px] text-ink-950">{children}</dd>
    </div>
  );
}

/** Fills an empty pane with a quiet dot grid and centres its content. */
export function PaneFill({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div className={cn('relative flex flex-1 items-center justify-center overflow-hidden bg-paper/60', className)}>
      <div aria-hidden className="pointer-events-none absolute inset-0 [background-image:radial-gradient(var(--color-ink-200)_1px,transparent_1px)] [background-size:20px_20px] [mask-image:radial-gradient(ellipse_at_center,black,transparent_75%)]" />
      <div className="relative">{children}</div>
    </div>
  );
}

/** Full-width notice strip with a tone accent on the leading edge. */
export function Banner({ tone, icon, children, compact }: { tone: 'amber' | 'red' | 'sky' | 'brand' | 'green'; icon: ReactNode; children: ReactNode; compact?: boolean }) {
  const tones = {
    green: ['bg-green-50 text-green-700', 'bg-green-600'],
    amber: ['bg-amber-100/45 text-amber-700', 'bg-amber-500'],
    red: ['bg-red-100/45 text-red-700', 'bg-red-500'],
    sky: ['bg-sky-100/45 text-sky-700', 'bg-sky-500'],
    brand: ['bg-brand-50 text-brand-700', 'bg-brand-500'],
  }[tone];
  return (
    <div role="note" className={cn('relative flex items-start gap-2.5 border-b border-line', compact ? 'py-2 text-xs font-medium' : 'py-3 text-[13.5px]', GUTTER, tones[0])}>
      <span aria-hidden className={cn('absolute inset-y-0 start-0 w-[3px]', tones[1])} />
      <span className="mt-0.5 shrink-0 [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">{children}</div>
    </div>
  );
}
