import { useEffect, useState, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Field, inputClass } from './Dialog';
import { Button } from './Button';
import { FormError, errorFor } from './Form';

/**
 * Confirmation for a state-changing action (suspend, hide, revoke, publish…), with an
 * optional free-text reason. Server errors show inline: a 422 on `reasonField` under the
 * reason box, anything else under the form. The dialog stays open until the caller closes it.
 */
export function ConfirmDialog({
  open, onClose, onConfirm, title, description, confirmLabel, danger, loading, error,
  reason, reasonLabel, reasonHint, reasonField = 'reason', minLength = 3, children, disabled,
}: {
  open: boolean;
  onClose: () => void;
  /** `reason` is the trimmed text, or undefined when no reason box is shown or it was left empty. */
  onConfirm: (reason?: string) => void;
  title: string;
  description?: ReactNode;
  confirmLabel?: string;
  danger?: boolean;
  loading?: boolean;
  error?: unknown;
  /** Show a reason box: required (needs `minLength` characters) or optional. */
  reason?: 'required' | 'optional';
  reasonLabel?: string;
  reasonHint?: string;
  /** The request field the reason is sent as, to place its 422 message. */
  reasonField?: string;
  minLength?: number;
  /** Extra form content above the reason box. */
  children?: ReactNode;
  /** Keeps the confirm button disabled (e.g. extra fields not filled). */
  disabled?: boolean;
}) {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  useEffect(() => { if (open) setText(''); }, [open]);

  const trimmed = text.trim();
  const valid = reason !== 'required' || trimmed.length >= minLength;
  const reasonError = errorFor(error, reasonField);

  return (
    <Dialog open={open} onClose={onClose} title={title} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant={danger ? 'danger' : 'primary'} loading={loading} disabled={!valid || disabled}
          onClick={() => onConfirm(reason ? trimmed || undefined : undefined)}>
          {confirmLabel ?? t('common.confirm')}
        </Button>
      </>
    }>
      <div className="space-y-4">
        {description && <div className="text-[13.5px] leading-relaxed text-ink-700">{description}</div>}
        {children}
        {reason && (
          <Field label={reasonLabel ?? (reason === 'required' ? t('common.reason') : `${t('common.reason')} ${t('ui.optional')}`)} hint={reasonHint} error={reasonError}>
            <textarea className={`${inputClass} min-h-24 resize-y`} autoFocus maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
        )}
        <FormError error={error} except={[reasonField]} />
      </div>
    </Dialog>
  );
}
