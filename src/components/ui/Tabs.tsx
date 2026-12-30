import { NavLink, useLocation } from 'react-router-dom';
import { useGlide } from '@/lib/useGlide';
import { cn } from '@/lib/cn';

/**
 * Route-backed underline tabs (queues, scopes, log kinds). Meant to sit on the bottom
 * edge of the PageHeader: the active tab's orange rule replaces the header's hairline.
 */
export function TabLinks({ items }: { items: { to: string; label: string; count?: number; end?: boolean }[] }) {
  useLocation(); // re-measure when the route, and so the active tab, changes
  const { ref, style } = useGlide<HTMLElement>(`tabs:${items[0]?.to.split('/')[1] ?? ''}`);
  return (
    <nav ref={ref} className="relative -mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cn(
          'flex h-11 items-center gap-2 whitespace-nowrap text-[13.5px] font-medium transition-colors duration-150',
          isActive ? 'text-ink-950' : 'text-ink-500 hover:text-ink-900',
        )}>
          {({ isActive }) => (
            <>
              {it.label}
              {it.count !== undefined && (
                <span className={cn(
                  'num min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px]',
                  isActive ? 'bg-ink-900 text-surface' : 'bg-ink-100 text-ink-600',
                )}>{it.count}</span>
              )}
            </>
          )}
        </NavLink>
      ))}
      <span aria-hidden style={style} className="pointer-events-none absolute left-0 top-0 border-b-2 border-brand-500 transition-[transform,width] duration-300 ease-glide" />
    </nav>
  );
}

/** Compact segmented control for local state (e.g. a period picker). */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string;
}) {
  const { ref, style } = useGlide<HTMLDivElement>();
  return (
    <div ref={ref} role="radiogroup" aria-label={label} className="relative inline-flex max-w-full gap-0.5 overflow-x-auto rounded-[10px] bg-ink-100 p-[3px] [scrollbar-width:none]">
      <span aria-hidden style={style} className="absolute left-0 top-0 rounded-[7px] bg-surface shadow-[var(--shadow-xs)] transition-[transform,width] duration-300 ease-glide dark:bg-ink-200" />
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn(
              'relative h-7 whitespace-nowrap rounded-[7px] px-3 text-[13px] font-medium transition-colors duration-150',
              on ? 'text-ink-950' : 'text-ink-500 hover:text-ink-900',
            )}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
