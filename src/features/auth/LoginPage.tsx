import { useState, type FormEvent } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowLeft, Languages, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { api, ApiError } from '@/api';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { BrandText, Logo } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { useSession } from './sessionStore';
import { env } from '@/config/env';
import { setLanguage } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';

const DEMO = ['admin', 'reviewer', 'followup', 'support', 'sales'] as const;

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { session, set } = useSession();
  const { theme, toggle } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [challengeId, setChallengeId] = useState<string | null>(null);

  const login = useMutation({ mutationFn: () => api.auth.login(email, password), onSuccess: (r) => setChallengeId(r.challengeId) });
  const verify = useMutation({
    mutationFn: () => api.auth.verify(challengeId!, code),
    onSuccess: (s) => { set(s); navigate('/', { replace: true }); },
  });

  if (session) return <Navigate to="/" replace />;

  const err = (login.error ?? verify.error) as ApiError | null;
  const submit = (e: FormEvent) => { e.preventDefault(); (challengeId ? verify : login).mutate(); };
  const back = () => { setChallengeId(null); setCode(''); verify.reset(); };

  return (
    <div className="grid min-h-screen bg-paper lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <BrandPanel />

      <section className="relative flex flex-col px-5 py-6 sm:px-10">
        <div className="flex items-center justify-between">
          <div className="lg:invisible" dir="ltr"><Logo tagline /></div>
          <div className="flex items-center gap-1">
            <button type="button" onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
              className="flex h-8 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-ink-700 hover:bg-ink-100 hover:text-ink-950">
              <Languages className="size-4" aria-hidden />{t('common.language')}
            </button>
            <button type="button" onClick={toggle} aria-label={t('common.toggleTheme')}
              className="grid size-8 place-items-center rounded-lg text-ink-700 hover:bg-ink-100 hover:text-ink-950">
              {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
            </button>
          </div>
        </div>

        <div className="flex flex-1 items-center justify-center py-10">
          <form onSubmit={submit} className="w-full max-w-[380px] animate-fade-in" key={challengeId ? 'otp' : 'creds'}>
            <div className="mb-8">
              <div className="mb-5 flex items-center gap-2">
                {[1, 2].map((n) => (
                  <span key={n} className={cn('h-1 rounded-full transition-all duration-300', (challengeId ? 2 : 1) >= n ? 'w-8 bg-brand-500' : 'w-4 bg-ink-200')} />
                ))}
                <span className="num ms-1 text-xs font-medium text-ink-500">{t('login.step', { n: challengeId ? 2 : 1 })}</span>
              </div>
              {challengeId && (
                <div className="mb-4 grid size-11 place-items-center rounded-xl border border-brand-600/20 bg-brand-50 text-brand-700"><ShieldCheck className="size-5" /></div>
              )}
              <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink-950">{challengeId ? t('login.otpTitle') : <BrandText text={t('login.title')} />}</h1>
              <p className="mt-2 text-[13.5px] text-ink-500">{challengeId ? t('login.otpHint') : t('login.subtitle')}</p>
            </div>

            {!challengeId ? (
              <div className="space-y-4">
                <Field label={t('login.email')} error={err?.fieldErrors.email?.[0]}>
                  <input className={cn(inputClass, 'h-11')} dir="ltr" type="email" autoComplete="username" placeholder="name@inside.sy" required autoFocus value={email} onChange={(e) => setEmail(e.target.value)} />
                </Field>
                <Field label={t('login.password')} error={err && !err.fieldErrors.email ? err.message : undefined}>
                  <input className={cn(inputClass, 'h-11')} dir="ltr" type="password" autoComplete="current-password" placeholder="••••••••" required value={password} onChange={(e) => setPassword(e.target.value)} />
                </Field>
                <Button type="submit" variant="primary" size="lg" className="mt-2 w-full" loading={login.isPending}>{t('login.submit')}</Button>
              </div>
            ) : (
              <div className="space-y-5">
                <Field label={t('login.otp')} error={err?.fieldErrors.code?.[0] ?? (err && !err.fieldErrors.code ? err.message : undefined)}>
                  <OtpInput value={code} onChange={setCode} invalid={!!err} />
                </Field>
                <Button type="submit" variant="primary" size="lg" className="w-full" disabled={code.length < 6} loading={verify.isPending}>{t('login.verify')}</Button>
                <button type="button" onClick={back} className="mx-auto flex items-center gap-1.5 text-[13px] text-ink-500 hover:text-ink-900">
                  <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('login.back')}
                </button>
              </div>
            )}

            {env.apiMode === 'mock' && !challengeId && (
              <div className="mt-8 rounded-xl border border-dashed border-line-strong p-4">
                <p className="mb-3 text-xs text-ink-500">{t('login.demo')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO.map((r) => {
                    const picked = email === `${r}@inside.sy`;
                    return (
                      <button key={r} type="button" onClick={() => { setEmail(`${r}@inside.sy`); setPassword('password'); }}
                        className={cn(
                          'flex h-8 items-center gap-2 rounded-full border ps-1 pe-3 text-[12.5px] transition-colors',
                          picked ? 'border-brand-600/40 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-700 hover:border-ink-300 hover:text-ink-950',
                        )}>
                        <Avatar name={t(`roles.${r}`)} size="xs" className="size-6" />{t(`roles.${r}`)}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </form>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink-400">
          <Lock className="size-3" aria-hidden />{t('login.secure')}
        </p>
      </section>
    </div>
  );
}

/** One real input (keeps paste, autofill and one-time-code support) drawn as six cells. */
function OtpInput({ value, onChange, invalid }: { value: string; onChange: (v: string) => void; invalid?: boolean }) {
  const [focused, setFocused] = useState(true);
  return (
    <div className="relative" dir="ltr">
      <input
        className="absolute inset-0 z-10 w-full cursor-text opacity-0"
        inputMode="numeric" autoComplete="one-time-code" maxLength={6} autoFocus required
        value={value} onFocus={() => setFocused(true)} onBlur={() => setFocused(false)}
        onChange={(e) => onChange(e.target.value.replace(/\D/g, '').slice(0, 6))}
      />
      <div className="grid grid-cols-6 gap-2" aria-hidden>
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && (i === value.length || (i === 5 && value.length === 6));
          return (
            <div key={i} className={cn(
              'num grid h-13 place-items-center rounded-xl border bg-surface text-xl font-semibold text-ink-950 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] duration-150',
              invalid ? 'border-red-700/40' : active ? 'border-brand-500 ring-[3px] ring-brand-500/20' : value[i] ? 'border-brand-500 text-brand-600' : 'border-line-strong',
            )}>
              {value[i] ?? (active ? <span className="h-5 w-px animate-pulse bg-brand-500" /> : '')}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function BrandPanel() {
  const { t } = useTranslation();
  return (
    <section className="relative hidden overflow-hidden bg-night-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
      {/* Atmosphere: the logo's frame at architectural scale, an orange corner glow, a fine grid. */}
      <div aria-hidden className="pointer-events-none absolute inset-0">
        <div className="absolute -top-32 -left-32 size-[440px] rounded-full bg-[#f7941d]/20 blur-[110px]" />
        <div className="absolute inset-0 opacity-[0.05] [background-image:linear-gradient(to_right,white_1px,transparent_1px),linear-gradient(to_bottom,white_1px,transparent_1px)] [background-size:48px_48px] [mask-image:radial-gradient(ellipse_at_center,black_30%,transparent_75%)]" />
        <svg className="absolute -bottom-24 -right-24 size-[560px]" viewBox="0 0 466 464">
          <path d="M0 0H130A130 130 0 0 1 0 130Z" fill="#f7941d" fillOpacity="0.9" />
          <path d="M0 168H38V428H235V373H270V463H0Z" fill="white" fillOpacity="0.06" />
          <path d="M167 0H465V118H428V38H167Z" fill="white" fillOpacity="0.06" />
        </svg>
      </div>

      <div className="relative flex items-center justify-between gap-4">
        <span dir="ltr"><Logo size="lg" tagline inverse /></span>
        <span className="rounded-full border border-white/15 bg-white/[0.04] px-3 py-1 text-xs text-white/70">{t('app.panel')}</span>
      </div>

      <div className="relative max-w-md">
        <span aria-hidden className="mb-6 block h-1 w-12 rounded-full bg-[#f7941d]" />
        <p className="text-[32px] font-semibold leading-[1.35] tracking-tight">{t('login.heroTitle')}</p>
        <p className="mt-5 text-[15px] leading-relaxed text-white/60">{t('login.heroBody')}</p>
      </div>

      <div className="num relative grid max-w-md grid-cols-2 divide-x divide-white/10 border-t border-white/10 pt-6 rtl:divide-x-reverse">
        {[
          { v: '1,000', l: t('login.statRequests') },
          { v: '50', l: t('login.statOffices') },
        ].map((s) => (
          <div key={s.l} className="px-6 first:ps-0">
            <div className="text-[26px] font-semibold tracking-tight">{s.v}<span className="text-[#f7941d]">+</span></div>
            <div className="mt-0.5 text-[13px] text-white/55">{s.l}</div>
          </div>
        ))}
      </div>
    </section>
  );
}
