import { useTranslation } from 'react-i18next';
import { cn } from '@/lib/cn';

/**
 * Inside brand mark, redrawn from the logo: two frame brackets ("من زاوية مختلفة" — from a
 * different angle) and the orange quarter-dot. Brackets use currentColor so the mark
 * follows the theme; the dot is always brand orange.
 */
export function LogoMark({ className, title }: { className?: string; title?: string }) {
  return (
    <svg viewBox="0 0 466 464" className={cn('size-8 shrink-0 text-ink-900', className)} role={title ? 'img' : undefined} aria-label={title} aria-hidden={title ? undefined : true}>
      <path d="M0 0H130A130 130 0 0 1 0 130Z" fill="var(--color-brand-500)" />
      <path d="M0 168H38V428H235V373H270V463H0Z" fill="currentColor" />
      <path d="M167 0H465V118H428V38H167Z" fill="currentColor" />
    </svg>
  );
}

/** "INSİDE" wordmark with the orange accent over the second I, as in the logo. */
export function Wordmark({ className }: { className?: string }) {
  return (
    <span dir="ltr" className={cn('inline-flex items-baseline font-bold uppercase leading-none tracking-[0.04em] text-ink-900', className)}>
      INS
      <span className="relative">
        I
        <span aria-hidden className="absolute -top-[0.3em] left-[0.04em] size-[0.26em] rounded-tr-full bg-brand-500" />
      </span>
      DE
    </span>
  );
}

/** Renders "Inside" inside copy as an orange INSIDE, as the app does in "مكانك صار بـ INSIDE !". */
export function BrandText({ text }: { text: string }) {
  const parts = text.split(/(inside)/i);
  return <>{parts.map((p, i) => (/^inside$/i.test(p) ? <bdi key={i} className="font-bold text-brand-500">INSIDE</bdi> : p))}</>;
}

/** Mark + wordmark lockup, optionally with the Arabic tagline. `inverse` = white on dark, as on the app splash. */
export function Logo({ tagline, inverse, className, size = 'md' }: { tagline?: boolean; inverse?: boolean; className?: string; size?: 'md' | 'lg' }) {
  const { t } = useTranslation();
  return (
    <span className={cn('inline-flex items-center', size === 'lg' ? 'gap-3.5' : 'gap-2.5', className)}>
      <LogoMark className={cn(size === 'lg' ? 'size-11' : 'size-8', inverse && 'text-white')} />
      <span className="flex flex-col">
        <Wordmark className={cn(size === 'lg' ? 'text-[26px]' : 'text-[19px]', inverse && 'text-white')} />
        {tagline && (
          <span className={cn('mt-1.5 font-medium leading-none', inverse ? 'text-brand-500' : 'text-brand-600', size === 'lg' ? 'text-sm' : 'text-[11.5px]')}>{t('app.tagline')}</span>
        )}
      </span>
    </span>
  );
}
