import { forwardRef, type ButtonHTMLAttributes } from 'react';
import { Loader2 } from 'lucide-react';
import { cn } from '@/lib/cn';

type Variant = 'primary' | 'dark' | 'secondary' | 'ghost' | 'danger';
type Size = 'sm' | 'md' | 'lg' | 'icon';

interface Props extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: Variant;
  size?: Size;
  loading?: boolean;
}

const variants: Record<Variant, string> = {
  // Brand orange with dark text: white on this orange is only 2.2:1, too faint to read.
  primary:
    'bg-brand-500 font-semibold text-night-950 hover:bg-brand-400 disabled:bg-ink-200 disabled:text-ink-500',
  // Charcoal, like the app's selected chips and nav bar. Inverts in dark mode via the ink scale.
  dark:
    'bg-ink-900 text-surface hover:bg-ink-800 disabled:bg-ink-300',
  secondary:
    'bg-surface text-ink-900 border border-line-strong hover:bg-paper hover:border-ink-300',
  ghost: 'text-ink-700 hover:bg-ink-100 hover:text-ink-950',
  danger:
    'bg-surface text-red-700 border border-red-100 hover:bg-red-100/60 hover:border-red-700/25',
};
const sizes: Record<Size, string> = {
  sm: 'h-8 gap-1.5 px-3 text-[13px] [&_svg]:size-3.5',
  md: 'h-9 gap-2 px-3.5 text-[13.5px] [&_svg]:size-4',
  lg: 'h-11 gap-2 px-5 text-sm [&_svg]:size-4',
  icon: 'size-9 [&_svg]:size-[18px]',
};

export const Button = forwardRef<HTMLButtonElement, Props>(function Button(
  { variant = 'secondary', size = 'md', loading, disabled, className, children, type = 'button', ...rest }, ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center rounded-[10px] font-medium transition-[background-color,border-color,color,box-shadow,scale] duration-150',
        'active:scale-[0.97] disabled:pointer-events-none disabled:opacity-60 [&_svg]:shrink-0',
        variants[variant], sizes[size], className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
