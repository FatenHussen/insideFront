import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { ApiError } from '@/api/errors';

export interface ReasonChoice { value: string; label: string }

/**
 * Shared "decision with a mandatory reason" dialog (reject, request changes, close).
 * Free text by default; with `reasons` the reason is picked from a list (e.g. listing
 * rejection codes) and the text becomes an optional note.
 */
export function ReasonDialog({ open, title, hint, noteLabel, noteHint, confirmLabel, danger, loading, error, reasons, minLength = 1, onClose, onConfirm }: {
  open: boolean; title: string; hint?: string; confirmLabel: string; danger?: boolean;
  /** With `reasons`: the note field's label and hint. Defaults to an internal note; say so when the other party sees it. */
  noteLabel?: string; noteHint?: string;
  loading?: boolean; error?: unknown; reasons?: ReasonChoice[]; minLength?: number;
  onClose: () => void; onConfirm: (input: { reason: string; note?: string }) => void;
}) {
  const { t } = useTranslation();
  const [reason, setReason] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (open) { setReason(''); setNote(''); } }, [open]);

  const err = error instanceof ApiError ? error : null;
  const reasonError = err?.fieldErrors?.reason?.[0] ?? err?.fieldErrors?.reason_code?.[0];
  const noteError = err?.fieldErrors?.note?.[0];
  const general = err && !reasonError && !noteError ? err.message : undefined;
  const valid = reasons ? reason !== '' : reason.trim().length >= minLength;
  const confirm = () => onConfirm(reasons ? { reason, note: note.trim() || undefined } : { reason: reason.trim() });

  return (
    <Dialog open={open} onClose={onClose} title={title} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!valid} onClick={confirm}>{confirmLabel}</Button>
      </>
    }>
      <div className="space-y-4">
        {reasons ? (
          <>
            <Field label={t('common.reason')} hint={hint} error={reasonError}>
              <select className={inputClass} autoFocus value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="" disabled>{t('common.chooseReason')}</option>
                {reasons.map((r) => <option key={r.value} value={r.value}>{r.label}</option>)}
              </select>
            </Field>
            <Field label={noteLabel ?? t('common.note')} hint={noteHint} error={noteError}>
              <textarea className={`${inputClass} min-h-24 resize-y`} maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
            </Field>
          </>
        ) : (
          <Field label={t('common.reason')} hint={hint} error={reasonError}>
            <textarea className={`${inputClass} min-h-28 resize-y`} autoFocus maxLength={2000} value={reason} onChange={(e) => setReason(e.target.value)} />
          </Field>
        )}
        {general && <p role="alert" className="text-xs text-red-700">{general}</p>}
      </div>
    </Dialog>
  );
}
