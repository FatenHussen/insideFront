import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/cn';

/**
 * Route-backed underline tabs (queues, scopes, log kinds). Meant to sit on the bottom
 * edge of the PageHeader: the active tab's orange rule replaces the header's hairline.
 */
export function TabLinks({ items }: { items: { to: string; label: string; count?: number; end?: boolean }[] }) {
  return (
    <nav className="-mb-px flex gap-6 overflow-x-auto [scrollbar-width:none]">
      {items.map((it) => (
        <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => cn(
          'flex h-11 items-center gap-2 whitespace-nowrap border-b-2 text-[13.5px] font-medium transition-colors duration-150',
          isActive ? 'border-brand-500 text-ink-950' : 'border-transparent text-ink-500 hover:border-ink-300 hover:text-ink-900',
        )}>
          {({ isActive }) => (
            <>
              {it.label}
              {it.count !== undefined && (
                <span className={cn(
                  'num min-w-5 rounded-full px-1.5 text-center text-[11px] font-semibold leading-[18px]',
                  isActive ? 'bg-brand-500 text-white' : 'bg-ink-100 text-ink-700',
                )}>{it.count}</span>
              )}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  );
}

/** Compact segmented control for local state (e.g. a period picker). */
export function Segmented<T extends string>({ value, options, onChange, label }: {
  value: T; options: { value: T; label: string }[]; onChange: (v: T) => void; label?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex max-w-full gap-0.5 overflow-x-auto rounded-xl bg-ink-100 p-1">
      {options.map((o) => {
        const on = value === o.value;
        return (
          <button key={o.value} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.value)}
            className={cn(
              'h-7 whitespace-nowrap rounded-md px-3 text-[13px] font-medium transition-[background-color,color,box-shadow] duration-150',
              on ? 'bg-surface text-ink-950 shadow-[var(--shadow-xs)] dark:bg-ink-200' : 'text-ink-500 hover:text-ink-900',
            )}>
            {o.label}
          </button>
        );
      })}
    </div>
  );
}
