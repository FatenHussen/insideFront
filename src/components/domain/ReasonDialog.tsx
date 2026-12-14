import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import type { ApiError } from '@/api';

/** Shared "decision with a mandatory reason" dialog (reject, request changes, close). */
export function ReasonDialog({ open, title, hint, confirmLabel, danger, loading, error, onClose, onConfirm }: {
  open: boolean; title: string; hint?: string; confirmLabel: string; danger?: boolean;
  loading?: boolean; error?: ApiError | null; onClose: () => void; onConfirm: (reason: string) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  useEffect(() => { if (open) setReason(''); }, [open]);

  return (
    <Dialog open={open} onClose={onClose} title={title} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!reason.trim()} onClick={() => onConfirm(reason.trim())}>{confirmLabel}</Button>
      </>
    }>
      <Field label={t('common.reason')} hint={hint} error={error?.fieldErrors.reason?.[0]}>
        <textarea className={`${inputClass} min-h-28 resize-y`} autoFocus value={reason} onChange={(e) => setReason(e.target.value)} />
      </Field>
    </Dialog>
  );
}
