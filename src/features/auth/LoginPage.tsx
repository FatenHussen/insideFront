import { useEffect, useState, type FormEvent, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, ArrowLeft, Check, Copy, KeyRound, Languages, Lock, Moon, ShieldCheck, Sun } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { AccessGrant, LoginChallenge, MfaEnrollment, MfaProof } from '@/domain/types';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { BrandText, Logo } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { useSession } from './sessionStore';
import { env } from '@/config/env';
import { setLanguage } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';

const DEMO = [
  { login: 'admin', role: 'admin' }, { login: 'reviewer', role: 'reviewer' }, { login: 'followup', role: 'follow_up' },
  { login: 'support', role: 'support' }, { login: 'sales', role: 'sales' }, { login: 'newstaff', role: 'new' },
] as const;

/**
 * Sign-in (docs/DASHBOARD_API.md §6): password → challenge token → MFA → access token.
 * The challenge token lives only in this component's state; the access token is stored
 * (sessionStorage) once MFA succeeds — after the recovery codes were shown, on first sign-in.
 */
type Step =
  | { kind: 'credentials' }
  | { kind: 'enroll'; challenge: string }
  | { kind: 'verify'; challenge: string }
  | { kind: 'recovery'; grant: AccessGrant };

export function LoginPage() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const token = useSession((s) => s.token);
  const ended = useSession((s) => s.ended);
  const signIn = useSession((s) => s.signIn);
  const { theme, toggle } = useTheme();
  const [step, setStep] = useState<Step>({ kind: 'credentials' });
  const [notice, setNotice] = useState<string | null>(ended === 'expired' ? t('login.sessionExpired') : null);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');

  const finish = (grant: AccessGrant) => { signIn(grant); navigate('/', { replace: true }); };
  /** The challenge token died (5 minutes, or replaced by a newer login): start over. */
  const restart = (message: string | null) => { setStep({ kind: 'credentials' }); setNotice(message); };
  const onMfaError = (error: unknown) => {
    if (error instanceof ApiError && error.isUnauthorized) restart(t('login.challengeExpired'));
  };

  const submitCredentials = useMutation({
    mutationFn: () => api.auth.login(login.trim(), password),
    onSuccess: (r: LoginChallenge) => {
      setNotice(null);
      setPassword('');
      setStep(r.enrollmentRequired ? { kind: 'enroll', challenge: r.challengeToken } : { kind: 'verify', challenge: r.challengeToken });
    },
  });

  if (token && step.kind !== 'recovery') return <Navigate to="/" replace />;

  const n = step.kind === 'credentials' ? 1 : 2;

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
          <div className="w-full max-w-[400px] animate-fade-in rounded-2xl border border-line bg-surface p-6 shadow-[var(--shadow-card)] sm:p-7" key={step.kind}>
            <div className="mb-8">
              <div className="mb-5 flex items-center gap-2">
                {[1, 2].map((s) => (
                  <span key={s} className={cn('h-1 rounded-full transition-all duration-300', n >= s ? 'w-8 bg-brand-500' : 'w-4 bg-ink-200')} />
                ))}
                <span className="num ms-1 text-xs font-medium text-ink-500">{t('login.step', { n })}</span>
              </div>
              {step.kind !== 'credentials' && (
                <div className="mb-4 grid size-11 place-items-center rounded-xl border border-brand-600/20 bg-brand-50 text-brand-700">
                  {step.kind === 'recovery' ? <KeyRound className="size-5" /> : <ShieldCheck className="size-5" />}
                </div>
              )}
              <h1 className="text-[26px] font-semibold leading-tight tracking-tight text-ink-950">
                {step.kind === 'credentials' ? <BrandText text={t('login.title')} /> : t(`login.${step.kind}.title`)}
              </h1>
              <p className="mt-2 text-[13.5px] text-ink-500">{step.kind === 'credentials' ? t('login.subtitle') : t(`login.${step.kind}.hint`)}</p>
            </div>

            {notice && step.kind === 'credentials' && (
              <p role="status" className="mb-5 flex items-start gap-2 rounded-lg border border-amber-600/25 bg-amber-100/50 px-3 py-2.5 text-[13px] text-amber-800">
                <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{notice}
              </p>
            )}

            {step.kind === 'credentials' && (
              <CredentialsForm
                login={login} password={password} setLogin={setLogin} setPassword={setPassword}
                pending={submitCredentials.isPending} error={submitCredentials.error}
                onSubmit={() => submitCredentials.mutate()}
              />
            )}
            {step.kind === 'enroll' && (
              <EnrollStep challenge={step.challenge} onError={onMfaError} onBack={() => restart(null)}
                onDone={(grant) => setStep({ kind: 'recovery', grant })} />
            )}
            {step.kind === 'verify' && (
              <VerifyStep challenge={step.challenge} onError={onMfaError} onBack={() => restart(null)} onDone={finish} />
            )}
            {step.kind === 'recovery' && <RecoveryCodes grant={step.grant} onContinue={() => finish(step.grant)} />}

            {env.apiMode === 'mock' && step.kind === 'credentials' && (
              <div className="mt-8 rounded-xl border border-dashed border-line-strong bg-paper/70 p-4">
                <p className="mb-3 text-xs text-ink-500">{t('login.demo')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {DEMO.map((d) => {
                    const picked = login === d.login;
                    const label = d.role === 'new' ? t('login.demoNew') : t(`roles.${d.role}`);
                    return (
                      <button key={d.login} type="button" onClick={() => { setLogin(d.login); setPassword('password'); }}
                        className={cn(
                          'flex h-8 items-center gap-2 rounded-full border ps-1 pe-3 text-[12.5px] transition-colors',
                          picked ? 'border-brand-600/40 bg-brand-50 text-brand-700' : 'border-line bg-surface text-ink-700 hover:border-ink-300 hover:text-ink-950',
                        )}>
                        <Avatar name={label} size="xs" className="size-6" />{label}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>

        <p className="flex items-center justify-center gap-1.5 text-center text-xs text-ink-400">
          <Lock className="size-3" aria-hidden />{t('login.secure')}
        </p>
      </section>
    </div>
  );
}

/* ---------------------------------------------------------------- Step 1 */

function CredentialsForm({ login, password, setLogin, setPassword, pending, error, onSubmit }: {
  login: string; password: string; setLogin: (v: string) => void; setPassword: (v: string) => void;
  pending: boolean; error: unknown; onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const err = error instanceof ApiError ? error : null;
  const loginError = err?.fieldErrors?.login?.[0];
  const passwordError = err?.fieldErrors?.password?.[0];
  // Wrong credentials and an inactive account share one deliberately vague message.
  const general = err?.fieldErrors?.credentials ? t('login.errors.credentials') : err && !loginError && !passwordError ? err.message : undefined;
  const submit = (e: FormEvent) => { e.preventDefault(); onSubmit(); };

  return (
    <form onSubmit={submit} className="space-y-4" noValidate>
      <Field label={t('login.login')} error={loginError}>
        <input className={cn(inputClass, 'h-11')} dir="ltr" type="text" name="username" autoComplete="username" autoCapitalize="none" spellCheck={false}
          placeholder="name@inside.sy" required autoFocus value={login} onChange={(e) => setLogin(e.target.value)} />
      </Field>
      <Field label={t('login.password')} error={passwordError}>
        <input className={cn(inputClass, 'h-11')} dir="ltr" type="password" autoComplete="current-password" placeholder="••••••••" required
          value={password} onChange={(e) => setPassword(e.target.value)} />
      </Field>
      <FormError message={general} />
      <Button type="submit" variant="primary" size="lg" className="mt-2 w-full" loading={pending} disabled={!login.trim() || !password}>{t('login.submit')}</Button>
    </form>
  );
}

/* ---------------------------------------------------------------- Step 2a: first sign-in */

function EnrollStep({ challenge, onError, onBack, onDone }: {
  challenge: string; onError: (e: unknown) => void; onBack: () => void; onDone: (grant: AccessGrant) => void;
}) {
  const { t } = useTranslation();
  const [code, setCode] = useState('');
  const enroll = useMutation({ mutationFn: () => api.auth.enroll(challenge), onError });
  const confirm = useMutation({ mutationFn: () => api.auth.confirm(challenge, code), onSuccess: onDone, onError });

  // Ask for the secret once, as soon as the step opens.
  useEffect(() => { enroll.mutate(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const secret: MfaEnrollment | undefined = enroll.data;
  const submit = (e: FormEvent) => { e.preventDefault(); confirm.mutate(); };

  return (
    <form onSubmit={submit} className="space-y-5">
      <div className="flex flex-col items-center gap-3 rounded-xl border border-line bg-surface p-5">
        {secret ? (
          <>
            <div className="rounded-lg bg-white p-3"><QRCodeSVG value={secret.provisioningUri} size={176} marginSize={0} title={t('login.enroll.qr')} /></div>
            <div className="w-full text-center">
              <p className="text-xs text-ink-500">{t('login.enroll.manual')}</p>
              <code dir="ltr" className="mt-1 block select-all break-all font-mono text-[12.5px] text-ink-900">{secret.secret}</code>
            </div>
          </>
        ) : enroll.isError ? (
          <FormError message={enroll.error instanceof ApiError ? enroll.error.message : t('errors.UNKNOWN')} />
        ) : (
          <div className="grid size-[176px] place-items-center text-[13px] text-ink-500">{t('common.loading')}</div>
        )}
      </div>
      <Field label={t('login.otp')} error={mfaFieldError(confirm.error, 'code', t)}>
        <OtpInput value={code} onChange={setCode} invalid={!!confirm.error} />
      </Field>
      <FormError message={generalMfaError(confirm.error, ['code'])} />
      <Button type="submit" variant="primary" size="lg" className="w-full" disabled={!secret || code.length < 6} loading={confirm.isPending}>{t('login.enroll.submit')}</Button>
      <BackButton onClick={onBack} />
    </form>
  );
}

/* ---------------------------------------------------------------- Step 2b: every other sign-in */

function VerifyStep({ challenge, onError, onBack, onDone }: {
  challenge: string; onError: (e: unknown) => void; onBack: () => void; onDone: (grant: AccessGrant) => void;
}) {
  const { t } = useTranslation();
  const [useRecovery, setUseRecovery] = useState(false);
  const [code, setCode] = useState('');
  const [recovery, setRecovery] = useState('');
  const verify = useMutation({
    mutationFn: (proof: MfaProof) => api.auth.verify(challenge, proof),
    onSuccess: onDone,
    onError,
  });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    verify.mutate(useRecovery ? { recovery_code: recovery.trim().toLowerCase() } : { code });
  };
  const toggle = () => { setUseRecovery((v) => !v); verify.reset(); };

  return (
    <form onSubmit={submit} className="space-y-5">
      {useRecovery ? (
        <Field label={t('login.recoveryCode')} hint={t('login.recoveryHint')} error={mfaFieldError(verify.error, 'recovery_code', t)}>
          <input className={cn(inputClass, 'h-11 font-mono')} dir="ltr" autoComplete="off" spellCheck={false} maxLength={32} autoFocus required
            value={recovery} onChange={(e) => setRecovery(e.target.value.replace(/[^a-fA-F0-9]/g, ''))} />
        </Field>
      ) : (
        <Field label={t('login.otp')} error={mfaFieldError(verify.error, 'code', t)}>
          <OtpInput value={code} onChange={setCode} invalid={!!verify.error} />
        </Field>
      )}
      <FormError message={generalMfaError(verify.error, ['code', 'recovery_code'])} />
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={verify.isPending}
        disabled={useRecovery ? recovery.length !== 32 : code.length < 6}>{t('login.verify.submit')}</Button>
      <div className="flex flex-col items-center gap-3">
        <button type="button" onClick={toggle} className="text-[13px] font-medium text-brand-700 hover:underline">
          {useRecovery ? t('login.useAuthenticator') : t('login.useRecovery')}
        </button>
        <BackButton onClick={onBack} />
      </div>
    </form>
  );
}

/* ---------------------------------------------------------------- After first confirm */

function RecoveryCodes({ grant, onContinue }: { grant: AccessGrant; onContinue: () => void }) {
  const { t } = useTranslation();
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const codes = grant.recoveryCodes ?? [];
  const copy = async () => {
    try { await navigator.clipboard.writeText(codes.join('\n')); setCopied(true); } catch { /* clipboard unavailable: codes stay selectable */ }
  };

  return (
    <div className="space-y-5">
      <ol dir="ltr" className="grid grid-cols-1 gap-1.5 rounded-xl border border-line bg-surface p-4 font-mono text-[12.5px] text-ink-900 sm:grid-cols-2">
        {codes.map((c) => <li key={c} className="select-all break-all">{c}</li>)}
      </ol>
      <Button type="button" className="w-full" onClick={copy}>{copied ? <Check /> : <Copy />}{copied ? t('login.recovery.copied') : t('login.recovery.copy')}</Button>
      <label className="flex items-start gap-2.5 text-[13px] text-ink-700">
        <input type="checkbox" className="mt-0.5 size-4 shrink-0 rounded accent-brand-600" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
        {t('login.recovery.saved')}
      </label>
      <Button type="button" variant="primary" size="lg" className="w-full" disabled={!saved} onClick={onContinue}>{t('login.recovery.continue')}</Button>
    </div>
  );
}

/* ---------------------------------------------------------------- Bits */

type T = (key: string) => string;

/** A field error of an MFA step, worded for people (the API's own text is English). */
function mfaFieldError(error: unknown, field: 'code' | 'recovery_code', t: T): string | undefined {
  if (!(error instanceof ApiError) || !error.fieldErrors?.[field]?.length) return undefined;
  return t(field === 'code' ? 'login.errors.code' : 'login.errors.recovery');
}

/** Anything that is not a field error (429, network, 403…); 401 already sent the user back to step 1. */
function generalMfaError(error: unknown, fields: string[]): string | undefined {
  if (!(error instanceof ApiError) || error.isUnauthorized) return undefined;
  return fields.some((f) => error.fieldErrors?.[f]?.length) ? undefined : error.message;
}

function FormError({ message }: { message?: string }): ReactNode {
  if (!message) return null;
  return (
    <p role="alert" className="flex items-start gap-2 text-[13px] text-red-700">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{message}
    </p>
  );
}

function BackButton({ onClick }: { onClick: () => void }) {
  const { t } = useTranslation();
  return (
    <button type="button" onClick={onClick} className="mx-auto flex items-center gap-1.5 text-[13px] text-ink-500 hover:text-ink-900">
      <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('login.back')}
    </button>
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
