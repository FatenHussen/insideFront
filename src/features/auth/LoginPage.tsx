import { useEffect, useId, useRef, useState, type FormEvent, type InputHTMLAttributes, type ReactNode } from 'react';
import { Navigate, useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { QRCodeSVG } from 'qrcode.react';
import { AlertTriangle, ArrowLeft, Check, Copy, Eye, EyeOff, Languages, Lock, Moon, Sun } from 'lucide-react';
import { api, ApiError } from '@/api';
import type { AccessGrant, LoginChallenge, MfaEnrollment, MfaProof } from '@/domain/types';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { Logo } from '@/components/ui/Logo';
import { Avatar } from '@/components/ui/Avatar';
import { useSession } from './sessionStore';
import { env } from '@/config/env';
import { setLanguage } from '@/i18n';
import { useTheme } from '@/lib/theme';
import { cn } from '@/lib/cn';
// Damascus and Mount Qasioun at night, by Wurzelgnohm (CC0):
// https://commons.wikimedia.org/wiki/File:Jabal_Qasioun_at_Night.JPG
import cityPhoto from '@/assets/damascus-night.webp';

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
  /** False until the first step change: the page entrance plays once, step slides after that. */
  const [moved, setMoved] = useState(false);
  const [login, setLogin] = useState('');
  const [password, setPassword] = useState('');

  const finish = (grant: AccessGrant) => { signIn(grant); navigate('/', { replace: true }); };
  /** The challenge token died (5 minutes, or replaced by a newer login): start over. */
  const restart = (message: string | null) => { setMoved(true); setStep({ kind: 'credentials' }); setNotice(message); };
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

  const verifying = step.kind !== 'credentials';

  return (
    <div className="relative isolate flex min-h-dvh flex-col bg-night-950">
      <div aria-hidden className="fixed inset-0 -z-10 overflow-hidden">
        <img src={cityPhoto} alt="" fetchPriority="high" className="login-photo size-full object-cover" />
        <div className="absolute inset-0 bg-linear-to-t from-night-950/85 via-night-950/20 to-night-950/50" />
      </div>

      <header className="flex items-center justify-between px-5 py-5 sm:px-8 lg:px-16 lg:py-8">
        <span dir="ltr" className="login-logo"><Logo tagline inverse /></span>
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => setLanguage(i18n.language === 'ar' ? 'en' : 'ar')}
            className="flex h-9 items-center gap-1.5 rounded-lg px-2.5 text-[13px] font-medium text-white/85 transition-colors hover:bg-white/15 hover:text-white">
            <Languages className="size-4" aria-hidden />{t('common.language')}
          </button>
          <button type="button" onClick={toggle} aria-label={t('common.toggleTheme')}
            className="grid size-9 place-items-center rounded-lg text-white/85 transition-colors hover:bg-white/15 hover:text-white">
            {theme === 'dark' ? <Sun className="size-4" /> : <Moon className="size-4" />}
          </button>
        </div>
      </header>

      <main className="flex flex-1 items-center justify-center px-4 py-4 sm:px-8 lg:justify-start lg:px-16">
        {/* The app's own work sheet, large corner included, at sign-in size. */}
        <Sheet>
          <Steps current={verifying ? 2 : 1} />
          <div key={step.kind} className={verifying ? 'login-next' : moved ? 'login-back' : 'login-first'}>
            <div className="mb-7 mt-8">
              <h1 className="font-display text-2xl font-semibold leading-snug text-ink-950">
                {verifying ? t(`login.${step.kind}.title`) : t('login.title')}
              </h1>
              <p className="mt-2 text-sm leading-relaxed text-ink-600">{verifying ? t(`login.${step.kind}.hint`) : t('login.subtitle')}</p>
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
              <div className="mt-8 rounded-xl bg-paper p-4">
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
        </Sheet>
      </main>

      <footer className="flex items-center justify-center gap-1.5 px-5 pb-6 pt-2 text-center text-xs text-white/80 lg:justify-start lg:px-16">
        <Lock className="size-3" aria-hidden />{t('login.secure')}
      </footer>
    </div>
  );
}

/* ---------------------------------------------------------------- Step 1 */

function CredentialsForm({ login, password, setLogin, setPassword, pending, error, onSubmit }: {
  login: string; password: string; setLogin: (v: string) => void; setPassword: (v: string) => void;
  pending: boolean; error: unknown; onSubmit: () => void;
}) {
  const { t } = useTranslation();
  const [attempted, setAttempted] = useState(false);
  const [shown, setShown] = useState(false);
  const [caps, setCaps] = useState(false);
  const err = error instanceof ApiError ? error : null;
  const loginMissing = attempted && !login.trim();
  const passwordMissing = attempted && !password;
  const loginError = loginMissing ? t('login.errors.loginRequired') : err?.fieldErrors?.login?.[0];
  const passwordError = passwordMissing ? t('login.errors.passwordRequired') : err?.fieldErrors?.password?.[0];
  // Wrong credentials and an inactive account share one deliberately vague message.
  const general = err?.fieldErrors?.credentials ? t('login.errors.credentials') : err && !loginError && !passwordError ? err.message : undefined;
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setAttempted(true);
    if (login.trim() && password) { onSubmit(); return; }
    e.currentTarget.querySelector<HTMLInputElement>(login.trim() ? '[name=password]' : '[name=username]')?.focus();
  };

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <FormError message={general} />
      <TextField label={t('login.login')} error={loginError} type="text" name="username" autoComplete="username" autoCapitalize="none"
        spellCheck={false} placeholder="name@inside.sy" autoFocus value={login} onChange={(e) => setLogin(e.target.value)} />
      <TextField label={t('login.password')} error={passwordError} hint={caps ? t('login.capsLock') : undefined}
        type={shown ? 'text' : 'password'} name="password" autoComplete="current-password" autoCapitalize="none" spellCheck={false}
        value={password} onChange={(e) => setPassword(e.target.value)}
        onKeyUp={(e) => setCaps(e.getModifierState('CapsLock'))} onBlur={() => setCaps(false)}
        action={
          <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? t('login.hidePassword') : t('login.showPassword')}
            className="absolute inset-y-1 right-1 grid w-10 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-900">
            {shown ? <EyeOff className="size-4" aria-hidden /> : <Eye className="size-4" aria-hidden />}
          </button>
        } />
      <Button type="submit" variant="primary" size="lg" className="w-full" loading={pending}>{t('login.submit')}</Button>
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
            <div className="rounded-lg bg-white p-3"><QRCodeSVG value={secret.provisioningUri} size={148} marginSize={0} title={t('login.enroll.qr')} /></div>
            <div className="w-full text-center">
              <p className="text-xs text-ink-500">{t('login.enroll.manual')}</p>
              <code dir="ltr" className="mt-1 block select-all break-all font-mono text-[12.5px] text-ink-900">{secret.secret}</code>
            </div>
          </>
        ) : enroll.isError ? (
          <FormError message={enroll.error instanceof ApiError ? enroll.error.message : t('errors.UNKNOWN')} />
        ) : (
          <div className="grid size-[172px] place-items-center text-[13px] text-ink-500">{t('common.loading')}</div>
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
    // A rejected code is cleared, ready for the next one.
    onError: (e) => { setCode(''); onError(e); },
  });
  /** The sixth digit submits: there is nothing left to decide. */
  const enterCode = (next: string) => {
    setCode(next);
    if (next.length === 6 && next !== code && !verify.isPending) verify.mutate({ code: next });
  };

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
          <OtpInput value={code} onChange={enterCode} invalid={!!verify.error && !code} />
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
    <p role="alert" className="login-shake flex items-start gap-2 rounded-[10px] bg-red-100/60 px-3 py-2.5 text-[13px] text-red-700">
      <AlertTriangle className="mt-0.5 size-4 shrink-0" aria-hidden />{message}
    </p>
  );
}

/** A labelled input with room for a control inside it. Values are always typed left to right. */
function TextField({ label, error, hint, action, ...input }: {
  label: string; error?: string; hint?: string; action?: ReactNode;
} & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className="space-y-1.5">
      <label htmlFor={id} className="block text-[13px] font-medium text-ink-800">{label}</label>
      <div className="relative" dir="ltr">
        <input {...input} id={id} required aria-invalid={!!error} aria-describedby={note ? `${id}-note` : undefined}
          className={cn(inputClass, 'h-12 text-base sm:text-sm', !!action && 'pr-12', error && 'border-red-700/60')} />
        {action}
      </div>
      {note && <p id={`${id}-note`} role={error ? 'alert' : 'status'} className={cn('text-xs', error ? 'text-red-700' : 'text-amber-800')}>{note}</p>}
    </div>
  );
}

/** The white sheet. It follows its content's height smoothly as steps and messages change. */
function Sheet({ children }: { children: ReactNode }) {
  const content = useRef<HTMLDivElement>(null);
  const [height, setHeight] = useState<number>();
  useEffect(() => {
    const el = content.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setHeight(el.offsetHeight));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  return (
    <div style={{ height }}
      className="login-sheet w-full max-w-[460px] overflow-hidden rounded-2xl rounded-ss-[40px] bg-surface shadow-[var(--shadow-pop)] transition-[height] duration-300 ease-out">
      <div ref={content} className="p-6 sm:p-10">{children}</div>
    </div>
  );
}

/** Where the person is in the two-step sign-in. */
function Steps({ current }: { current: 1 | 2 }) {
  const { t } = useTranslation();
  return (
    <ol className="flex items-center gap-3 text-[13px]">
      {[t('login.steps.account'), t('login.steps.verify')].map((label, i) => {
        const done = i + 1 < current;
        const active = i + 1 === current;
        return (
          <li key={label} aria-current={active ? 'step' : undefined}
            className={cn('flex items-center gap-2', 'transition-colors duration-300', active ? 'font-medium text-ink-950' : 'text-ink-500')}>
            {i > 0 && (
              <span aria-hidden className="me-1 h-px w-8 bg-line-strong">
                <span className={cn('block h-full origin-left bg-green-600 transition-transform duration-500 rtl:origin-right', current > i ? 'scale-x-100' : 'scale-x-0')} />
              </span>
            )}
            <span className={cn('num grid size-6 place-items-center rounded-full text-xs font-semibold transition-colors duration-300',
              active ? 'bg-ink-900 text-surface' : done ? 'bg-green-100 text-green-700' : 'bg-ink-100 text-ink-600')}>
              {done ? <Check className="login-pop size-3.5" aria-hidden /> : i + 1}
            </span>
            {label}
          </li>
        );
      })}
    </ol>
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
      <div className={cn('grid grid-cols-6 gap-2', invalid && 'login-shake')} aria-hidden>
        {Array.from({ length: 6 }, (_, i) => {
          const active = focused && (i === value.length || (i === 5 && value.length === 6));
          return (
            <div key={i} className={cn(
              'num grid h-13 place-items-center rounded-xl border bg-surface text-xl font-semibold text-ink-950 shadow-[var(--shadow-xs)] transition-[border-color,box-shadow] duration-150',
              invalid ? 'border-red-700/40' : active ? 'border-brand-500 ring-[3px] ring-brand-500/20' : value[i] ? 'border-brand-500 text-brand-600' : 'border-line-strong',
            )}>
              {value[i] ? <span className="login-pop">{value[i]}</span> : (active ? <span className="h-5 w-px animate-pulse bg-brand-500" /> : '')}
            </div>
          );
        })}
      </div>
    </div>
  );
}
