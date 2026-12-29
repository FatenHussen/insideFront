import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, Field } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { FormError, Select, errorFor } from '@/components/ui/Form';
import { useStaffDirectory } from '@/features/lookups';
import { useCurrentUser } from '@/features/auth/sessionStore';

/**
 * Pick a staff member to assign a record to. The list is the active staff from GET /staff
 * (needs staff.view) who hold any of `eligible`; without staff.view only "me" is offered.
 * The API re-checks eligibility (422 on `field`).
 */
export function AssignDialog({ open, onClose, onAssign, title, eligible, currentId, loading, error, field = 'staff_id', withNote }: {
  open: boolean;
  onClose: () => void;
  onAssign: (staffId: string, note?: string) => void;
  title?: string;
  /** Permissions that make a staff member eligible (any of). */
  eligible: string[];
  currentId?: string | null;
  loading?: boolean;
  error?: unknown;
  /** Request field of the assignee, to place its 422 message. */
  field?: string;
  /** Show an optional note box (sent as the second argument). */
  withNote?: boolean;
}) {
  const { t } = useTranslation();
  const me = useCurrentUser();
  const directory = useStaffDirectory();
  const [staffId, setStaffId] = useState('');
  const [note, setNote] = useState('');
  useEffect(() => { if (open) { setStaffId(''); setNote(''); } }, [open]);

  const options = useMemo(() => {
    const list = directory.members
      ?.filter((m) => m.status === 'active' && (eligible.length === 0 || m.permissions.some((p) => eligible.includes(p))))
      .map((m) => ({ id: m.id, name: m.full_name }));
    if (list) return list;
    return me ? [{ id: me.id, name: me.full_name }] : [];
  }, [directory.members, eligible, me]);

  return (
    <Dialog open={open} onClose={onClose} title={title ?? t('ui.assign')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} disabled={!staffId || staffId === currentId}
          onClick={() => onAssign(staffId, note.trim() || undefined)}>{t('ui.assign')}</Button>
      </>
    }>
      <div className="space-y-4">
        <Field label={t('ui.assignTo')} error={errorFor(error, field)}>
          <Select autoFocus value={staffId} onChange={(e) => setStaffId(e.target.value)}>
            <option value="" disabled>{t('ui.chooseStaff')}</option>
            {options.map((o) => <option key={o.id} value={o.id} disabled={o.id === currentId}>{o.name}{o.id === me?.id ? ` (${t('common.account')})` : ''}</option>)}
          </Select>
        </Field>
        {withNote && (
          <Field label={`${t('common.note')}`}>
            <textarea className="block min-h-20 w-full resize-y rounded-lg border border-line-strong bg-surface px-3 py-2 text-[13.5px]" maxLength={2000} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
        )}
        <FormError error={error} except={[field, 'note']} />
      </div>
    </Dialog>
  );
}
