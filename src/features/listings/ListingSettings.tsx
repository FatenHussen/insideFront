import { useId, useState, type ReactNode } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { BellRing, Building2, CheckCircle2, EyeOff, Home, Lock, Minus, PhoneCall, Plus, RotateCcw, Sparkles, User } from 'lucide-react';
import { api } from '@/api';
import type { ListingSettings as Settings } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { ActionBar, Banner, GUTTER, Section, SectionHeader } from '@/components/ui/Section';
import { Button } from '@/components/ui/Button';
import { FormError, errorFor } from '@/components/ui/Form';
import { ErrorState, Loading } from '@/components/ui/States';
import { cn } from '@/lib/cn';

type Key = keyof Settings;

/** Limits and defaults of §21.9; the server enforces the same ones. */
const RULES: Record<Key, { min: number; max: number; initial: number }> = {
  availability_interval_days: { min: 7, max: 180, initial: 30 },
  availability_response_days: { min: 1, max: 30, initial: 7 },
  featured_duration_days: { min: 1, max: 90, initial: 7 },
};
const KEYS = Object.keys(RULES) as Key[];

const parse = (key: Key, text: string): number | null => {
  const n = Number(text);
  return text.trim() !== '' && Number.isInteger(n) && n >= RULES[key].min && n <= RULES[key].max ? n : null;
};

/** §21.3, §21.9: each rule says what it does, whom it touches and when a change takes effect. */
export function ListingSettings({ tabs }: { tabs: ReactNode }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'listings.settings.manage');
  const q = useQuery({ queryKey: ['listings', 'settings'], queryFn: api.moderation.settings });
  /** Only the fields the person touched. */
  const [draft, setDraft] = useState<Partial<Record<Key, string>>>({});
  const [saved, setSaved] = useState(false);
  const save = useMutation({
    mutationFn: (changes: Partial<Settings>) => api.moderation.updateSettings(changes),
    onSuccess: (s) => { qc.setQueryData(['listings', 'settings'], s); setDraft({}); setSaved(true); },
  });

  const header = <PageHeader icon={Home} title={t('moderation.settings.title')} subtitle={t('moderation.settings.subtitle')} tabs={tabs} />;
  if (q.isPending) return <>{header}<Loading /></>;
  if (q.isError) return <>{header}<ErrorState error={q.error} onRetry={() => q.refetch()} /></>;

  const stored = q.data;
  const text = (k: Key) => draft[k] ?? String(stored[k]);
  const changed = KEYS.filter((k) => draft[k] !== undefined && parse(k, draft[k]) !== stored[k]);
  const valid = KEYS.every((k) => draft[k] === undefined || parse(k, draft[k]) !== null);
  /** What the preview shows: the typed number, or the saved one while the typed one is not usable. */
  const preview = (k: Key) => parse(k, text(k)) ?? stored[k];

  const row = (k: Key) => (
    <SettingRow key={k} name={k} value={text(k)} stored={stored[k]} disabled={!canManage || save.isPending} error={errorFor(save.error, k)}
      onChange={(v) => { setSaved(false); save.reset(); setDraft((d) => ({ ...d, [k]: v })); }} />
  );

  return (
    <>
      {header}
      {!canManage && <Banner tone="sky" compact icon={<Lock />}>{t('moderation.settings.readOnly')}</Banner>}
      <form noValidate className="flex flex-1 flex-col" onSubmit={(e) => {
        e.preventDefault();
        if (!canManage || !valid || changed.length === 0) return;
        // Send only what changed; the server accepts any partial set.
        save.mutate(Object.fromEntries(changed.map((k) => [k, parse(k, draft[k]!)!])));
      }}>
        <Section>
          <SectionHeader icon={<BellRing />} title={t('moderation.settings.availability.title')} description={t('moderation.settings.availability.about')} />
          {row('availability_interval_days')}
          {row('availability_response_days')}
          <Cycle interval={preview('availability_interval_days')} response={preview('availability_response_days')} />
        </Section>
        <Section>
          <SectionHeader icon={<Sparkles />} title={t('moderation.settings.featuring.title')} description={t('moderation.settings.featuring.about')} />
          {row('featured_duration_days')}
        </Section>

        {canManage && (
          <ActionBar className="mt-auto">
            <div role="status" className="me-auto min-w-0 text-[13px]">
              {save.isError ? <FormError error={save.error} except={KEYS} className="text-[13px]" />
                : changed.length > 0 ? <span className="font-medium text-ink-900">{t('moderation.settings.unsaved', { count: changed.length })}</span>
                : saved ? <span className="inline-flex items-center gap-1.5 text-green-700"><CheckCircle2 className="size-4" aria-hidden />{t('moderation.settings.saved')}</span>
                : <span className="text-ink-500">{t('moderation.settings.noChanges')}</span>}
            </div>
            {Object.keys(draft).length > 0 && (
              <Button variant="ghost" disabled={save.isPending} onClick={() => { setDraft({}); save.reset(); }}>{t('moderation.settings.discard')}</Button>
            )}
            <Button type="submit" variant="primary" loading={save.isPending} disabled={changed.length === 0 || !valid}>{t('moderation.settings.save')}</Button>
          </ActionBar>
        )}
      </form>
    </>
  );
}

function SettingRow({ name, value, stored, disabled, error, onChange }: {
  name: Key; value: string; stored: number; disabled: boolean; error?: string; onChange: (v: string) => void;
}) {
  const { t } = useTranslation();
  const id = useId();
  const { min, max, initial } = RULES[name];
  const n = parse(name, value);
  const problem = n === null ? t('moderation.settings.outOfRange', { min, max }) : error;
  const step = (by: 1 | -1) => onChange(String(Math.min(max, Math.max(min, (Number.isFinite(Number(value)) ? Math.trunc(Number(value)) : stored) + by))));
  const stepButton = 'grid w-10 shrink-0 place-items-center text-ink-600 transition-colors hover:bg-ink-100 hover:text-ink-950 disabled:pointer-events-none disabled:text-ink-300 [&_svg]:size-4';

  return (
    <div className={cn('grid gap-x-12 gap-y-4 border-t border-line py-6 md:grid-cols-[minmax(0,1fr)_240px]', GUTTER)}>
      <div className="min-w-0 max-w-2xl">
        <label htmlFor={id} className="font-display text-[15px] font-semibold text-ink-950">{t(`moderation.settings.${name}.label`)}</label>
        <p id={`${id}-about`} className="mt-1.5 text-[13.5px] leading-relaxed text-ink-700">{t(`moderation.settings.${name}.about`)}</p>
        <dl className="mt-3 grid gap-x-4 gap-y-1.5 text-[13px] leading-relaxed sm:grid-cols-[auto_minmax(0,1fr)]">
          {(['scope', 'effect', 'applies'] as const).map((k) => (
            <div key={k} className="sm:contents">
              <dt className="text-ink-500">{t(`moderation.settings.facts.${k}`)}</dt>
              <dd className="text-ink-800">{t(`moderation.settings.${name}.${k}`)}</dd>
            </div>
          ))}
        </dl>
      </div>

      <div>
        <div className={cn(
          'flex h-11 w-full max-w-[240px] items-stretch overflow-hidden rounded-[10px] border bg-surface transition-[border-color,box-shadow]',
          'focus-within:border-brand-600 focus-within:shadow-[0_0_0_3px_color-mix(in_srgb,var(--color-brand-500)_20%,transparent)]',
          problem ? 'border-red-500' : 'border-line-strong', disabled && 'bg-ink-100',
        )}>
          <button type="button" className={stepButton} aria-label={t('moderation.settings.less')} disabled={disabled || (n !== null && n <= min)} onClick={() => step(-1)}><Minus aria-hidden /></button>
          <span className="flex min-w-0 flex-1 items-center justify-center gap-1.5 border-x border-line">
            <input id={id} type="text" inputMode="numeric" autoComplete="off" maxLength={3} disabled={disabled} value={value}
              aria-invalid={!!problem} aria-describedby={`${id}-about ${id}-help`}
              className="num w-12 bg-transparent text-center text-[17px] font-semibold text-ink-950 outline-none disabled:cursor-not-allowed disabled:text-ink-600"
              onChange={(e) => onChange(toLatinDigits(e.target.value).replace(/\D/g, ''))}
              onKeyDown={(e) => {
                if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
                e.preventDefault();
                step(e.key === 'ArrowUp' ? 1 : -1);
              }} />
            <span className="text-[13px] text-ink-500">{t('moderation.settings.unit', { count: Number(value) || stored })}</span>
          </span>
          <button type="button" className={stepButton} aria-label={t('moderation.settings.more')} disabled={disabled || (n !== null && n >= max)} onClick={() => step(1)}><Plus aria-hidden /></button>
        </div>
        <div id={`${id}-help`} className="mt-2 space-y-1 text-xs text-ink-500">
          {problem ? <p role="alert" className="text-red-700">{problem}</p> : <p>{t('moderation.settings.range', { min, max })}</p>}
          {n !== stored && <p className="font-medium text-ink-800">{t('moderation.settings.savedValue', { days: t('moderation.settings.days', { count: stored }) })}</p>}
          {n === initial ? <p>{t('moderation.settings.isDefault')}</p> : disabled ? null : (
            <button type="button" onClick={() => onChange(String(initial))} className="inline-flex items-center gap-1 font-medium text-brand-700 hover:underline">
              <RotateCcw className="size-3" aria-hidden />{t('moderation.settings.useDefault', { days: t('moderation.settings.days', { count: initial }) })}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

/** Arabic keyboards type ٠–٩ (or ۰–۹); the field keeps 0–9. */
const toLatinDigits = (s: string) => s.replace(/[٠-٩۰-۹]/g, (d) => String(d.charCodeAt(0) & 0xf));

/** The availability cycle drawn with the numbers on screen; segment lengths follow the days. */
function Cycle({ interval, response }: { interval: number; response: number }) {
  const { t } = useTranslation();
  const days = (count: number) => t('moderation.settings.days', { count });
  const stop = (day: number, title: string, line?: { days: number; tone: string }, body?: ReactNode) => (
    <li className="relative pb-6 ps-6 last:pb-0 md:pb-0 md:pe-5 md:ps-0 md:pt-7">
      {line && <span aria-hidden className={cn('absolute bottom-0 start-[5px] top-2 w-0.5 md:bottom-auto md:end-0 md:start-0 md:top-[5px] md:h-0.5 md:w-auto', line.tone)} />}
      <span aria-hidden className="absolute start-0 top-1 size-3 rounded-full border-[3px] border-ink-900 bg-paper md:top-0" />
      <p className="num text-xs text-ink-500">
        {t('moderation.settings.cycle.day', { n: day })}
        {line && <span className="sr-only"> ({days(line.days)})</span>}
      </p>
      <p className="mt-0.5 text-[13.5px] font-medium leading-snug text-ink-950">{title}</p>
      {body}
    </li>
  );
  return (
    <div className={cn('border-t border-line bg-paper py-6', GUTTER)}>
      <h3 className="text-[13.5px] font-semibold text-ink-950">{t('moderation.settings.cycle.title')}</h3>
      <ol className="mt-5 md:grid md:grid-cols-[minmax(170px,var(--a))_minmax(170px,var(--b))_minmax(260px,320px)]"
        style={{ '--a': `${interval}fr`, '--b': `${response}fr` } as React.CSSProperties}>
        {stop(0, t('moderation.settings.cycle.start'), { days: interval, tone: 'bg-ink-300' },
          <p className="mt-1 text-xs text-ink-600">{t('moderation.settings.cycle.wait', { days: days(interval) })}</p>)}
        {stop(interval, t('moderation.settings.cycle.ask'), { days: response, tone: 'bg-amber-500' },
          <p className="mt-1 text-xs text-ink-600">{t('moderation.settings.cycle.answer', { days: days(response) })}</p>)}
        {stop(interval + response, t('moderation.settings.cycle.end'), undefined, (
          <ul className="mt-2 space-y-2 text-[13px] leading-relaxed text-ink-700">
            <Outcome who={<><Building2 aria-hidden />{t('moderation.publisherTypes.office')}</>} icon={<EyeOff aria-hidden />}>{t('moderation.settings.cycle.office')}</Outcome>
            <Outcome who={<><User aria-hidden />{t('moderation.publisherTypes.owner')}</>} icon={<PhoneCall aria-hidden />}>{t('moderation.settings.cycle.owner')}</Outcome>
          </ul>
        ))}
      </ol>
      <p className="mt-5 max-w-2xl text-xs leading-relaxed text-ink-600">{t('moderation.settings.cycle.restart')}</p>
    </div>
  );
}

function Outcome({ who, icon, children }: { who: ReactNode; icon: ReactNode; children: ReactNode }) {
  return (
    <li>
      <span className="flex items-center gap-1.5 text-xs text-ink-500 [&_svg]:size-3.5">{who}</span>
      <span className="mt-0.5 flex items-start gap-1.5 text-ink-900 [&_svg]:mt-1 [&_svg]:size-3.5 [&_svg]:shrink-0">{icon}<span>{children}</span></span>
    </li>
  );
}
