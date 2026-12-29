import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useMutation } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { FormError, errorFor } from '@/components/ui/Form';
import { useSession } from './sessionStore';

/** POST /auth/password/change (§6.7). Success revokes every token, so the session ends. */
export function ChangePasswordDialog({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const clear = useSession((s) => s.clear);
  const [current, setCurrent] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');

  const save = useMutation({
    mutationFn: () => api.account.changePassword({ current_password: current, password, password_confirmation: confirm }),
    onSuccess: () => {
      clear();
      onClose();
      navigate('/login', { replace: true });
    },
  });

  return (
    <Dialog open={open} onClose={onClose} title={t('account.changePassword')} description={t('account.changeHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={save.isPending} disabled={password.length < 12} onClick={() => save.mutate()}>{t('common.save')}</Button>
      </>
    }>
      <div className="space-y-4">
        <Field label={t('account.currentPassword')} error={errorFor(save.error, 'current_password')}>
          <input className={inputClass} type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label={t('account.newPassword')} error={errorFor(save.error, 'password')}>
          <input className={inputClass} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label={t('account.confirmPassword')} error={errorFor(save.error, 'password_confirmation')}>
          <input className={inputClass} type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <FormError error={save.error} except={['current_password', 'password', 'password_confirmation']} />
      </div>
    </Dialog>
  );
}
