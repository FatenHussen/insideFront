import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { FormError, errorFor } from '@/components/ui/Form';
import { Logo } from '@/components/ui/Logo';

/** Public page: the invitation token in the URL is the credential (§6.8). */
export function AcceptInvitationPage() {
  const { t } = useTranslation();
  const [params] = useSearchParams();
  const token = params.get('token') ?? '';
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [done, setDone] = useState<string | null>(null);

  useEffect(() => {
    const meta = document.createElement('meta');
    meta.name = 'referrer';
    meta.content = 'no-referrer';
    document.head.appendChild(meta);
    return () => { meta.remove(); };
  }, []);

  const submit = useMutation({
    mutationFn: () => api.account.acceptInvitation({ token, password, password_confirmation: confirm }),
    onSuccess: (r) => setDone(r.username),
  });

  return (
    <div className="grid min-h-screen place-items-center bg-paper px-5">
      <div className="w-full max-w-[420px] rounded-[18px] border border-line bg-surface p-7 shadow-[var(--shadow-card)]">
        <div className="mb-6" dir="ltr"><Logo tagline /></div>
        <h1 className="text-xl font-semibold text-ink-950">{t('account.inviteTitle')}</h1>
        <p className="mt-1 text-[13px] text-ink-500">{t('account.inviteHint')}</p>
        {!token && <p role="alert" className="mt-4 text-[13px] text-red-700">{t('account.inviteMissing')}</p>}
        {done ? (
          <div className="mt-6 space-y-4">
            <p className="text-[13.5px] text-ink-800">{t('account.inviteDone', { username: done })}</p>
            <Link to="/login" className="text-[13.5px] font-medium text-brand-700 hover:underline">{t('account.goLogin')}</Link>
          </div>
        ) : (
          <form className="mt-6 space-y-4" onSubmit={(e) => { e.preventDefault(); submit.mutate(); }}>
            <Field label={t('login.password')} error={errorFor(submit.error, 'password')}>
              <input className={inputClass} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Field label={t('account.confirmPassword')} error={errorFor(submit.error, 'password_confirmation')}>
              <input className={inputClass} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
            </Field>
            <FormError error={submit.error} except={['password', 'password_confirmation', 'token']} />
            <Button type="submit" className="w-full" loading={submit.isPending} disabled={!token || password.length < 12}>{t('account.acceptInvite')}</Button>
          </form>
        )}
      </div>
    </div>
  );
}
