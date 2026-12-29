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
  // Brand orange with white text — the app's primary action ("أرسل رمز التأكيد", "تحقق وتابع").
  primary:
    'bg-brand-500 font-semibold text-white shadow-[inset_0_1px_0_rgb(255_255_255/0.22),0_1px_2px_rgb(224_125_11/0.35)] hover:bg-brand-600 disabled:bg-ink-300 disabled:text-ink-100 disabled:shadow-none',
  // Charcoal, like the app's selected chips and nav bar. Inverts in dark mode via the ink scale.
  dark:
    'bg-ink-900 text-paper shadow-[var(--shadow-xs)] hover:bg-ink-800 disabled:bg-ink-300 disabled:shadow-none',
  secondary:
    'bg-surface text-ink-900 border border-line-strong shadow-[var(--shadow-xs)] hover:bg-ink-100/60 hover:border-ink-300',
  ghost: 'text-ink-700 hover:bg-ink-100 hover:text-ink-950',
  danger:
    'bg-surface text-red-700 border border-red-100 shadow-[var(--shadow-xs)] hover:bg-red-100/60 hover:border-red-700/25',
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
        'inline-flex shrink-0 select-none items-center justify-center rounded-[10px] font-medium transition-[background-color,border-color,color,box-shadow,transform] duration-150',
        'active:translate-y-px disabled:pointer-events-none disabled:opacity-60 [&_svg]:shrink-0',
        variants[variant], sizes[size], className,
      )}
      {...rest}
    >
      {loading && <Loader2 className="animate-spin" aria-hidden />}
      {children}
    </button>
  );
});
