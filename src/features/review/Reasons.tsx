import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ListX, Pencil, Plus } from 'lucide-react';
import { api } from '@/api';
import type { RejectionReason } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, FormGrid, TextInput, Toggle, errorFor } from '@/components/ui/Form';
import { fmtNumber } from '@/lib/format';

const CODE = /^[a-z][a-z0-9_]*$/;

/**
 * §20.11–20.13 rejection reasons. Everyone who reviews (listings.review) sees the full list,
 * inactive ones included; rejection_reasons.manage adds and edits. The code never changes.
 */
export function RejectionReasons() {
  const { t } = useTranslation();
  const canManage = can(usePermissions(), 'rejection_reasons.manage');
  const [editing, setEditing] = useState<RejectionReason | 'new' | null>(null);
  const q = useQuery({ queryKey: ['review', 'reasons'], queryFn: api.moderation.rejectionReasons });
  const sorted = q.data ? [...q.data].sort((a, b) => a.display_order - b.display_order) : undefined;

  return (
    <div className="flex flex-1 flex-col">
      <DataTable query={{ ...q, data: sorted }} rowKey={(r) => r.id} emptyIcon={<ListX />}
        onRowClick={canManage ? setEditing : undefined}
        toolbarEnd={canManage && <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus />{t('moderation.review.reasons.create')}</Button>}
        columns={[
          { key: 'order', header: '#', className: 'w-14', cell: (r) => <span className="num text-ink-500">{fmtNumber(r.display_order)}</span> },
          { key: 'code', header: t('moderation.review.reasons.code'), cell: (r) => <bdi dir="ltr" className="num text-[13px] text-ink-700">{r.code}</bdi> },
          { key: 'ar', header: t('moderation.review.reasons.labelAr'), cell: (r) => <span className="font-medium text-ink-950" dir="rtl">{r.label.ar}</span> },
          { key: 'en', header: t('moderation.review.reasons.labelEn'), className: 'hidden md:table-cell', cell: (r) => <span dir="ltr">{r.label.en}</span> },
          { key: 'active', header: t('ui.status'), cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'} dot>{r.is_active ? t('ui.active') : t('ui.inactive')}</Badge> },
          ...(canManage ? [{ key: 'edit', header: <span className="sr-only">{t('ui.edit')}</span>, className: 'w-10 text-end', cell: () => <Pencil className="inline size-4 text-ink-300" aria-hidden /> }] : []),
        ]} />
      {canManage && <ReasonForm reason={editing} onClose={() => setEditing(null)} nextOrder={(sorted?.at(-1)?.display_order ?? 0) + 10} />}
    </div>
  );
}

function ReasonForm({ reason, onClose, nextOrder }: { reason: RejectionReason | 'new' | null; onClose: () => void; nextOrder: number }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const isNew = reason === 'new';
  const existing = reason && reason !== 'new' ? reason : null;
  const [code, setCode] = useState('');
  const [ar, setAr] = useState('');
  const [en, setEn] = useState('');
  const [order, setOrder] = useState('');
  const [active, setActive] = useState(true);

  const save = useMutation({
    mutationFn: () => {
      const display_order = order.trim() === '' ? undefined : Number(order);
      return existing
        ? api.moderation.updateRejectionReason(existing.id, { label_ar: ar.trim(), label_en: en.trim(), display_order, is_active: active })
        : api.moderation.createRejectionReason({ code: code.trim(), label_ar: ar.trim(), label_en: en.trim(), display_order });
    },
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['review', 'reasons'] });
      onClose();
    },
  });

  useEffect(() => {
    if (!reason) return;
    save.reset();
    setCode(existing?.code ?? '');
    setAr(existing?.label.ar ?? '');
    setEn(existing?.label.en ?? '');
    setOrder(String(existing?.display_order ?? nextOrder));
    setActive(existing?.is_active ?? true);
  }, [reason]); // eslint-disable-line react-hooks/exhaustive-deps

  const codeOk = !isNew || CODE.test(code.trim());
  const valid = codeOk && ar.trim().length > 0 && en.trim().length > 0 && (order.trim() === '' || Number.isInteger(Number(order)));

  return (
    <Dialog open={!!reason} onClose={onClose} title={isNew ? t('moderation.review.reasons.create') : t('moderation.review.reasons.edit')}
      footer={(
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>{t('common.save')}</Button>
        </>
      )}>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) save.mutate(); }}>
        <Field label={t('moderation.review.reasons.code')} hint={t('moderation.review.reasons.codeHint')}
          error={errorFor(save.error, 'code') ?? (isNew && code.trim() && !codeOk ? t('moderation.review.reasons.codeHint') : undefined)}>
          <TextInput dir="ltr" value={code} disabled={!isNew} maxLength={64} autoComplete="off" spellCheck={false}
            onChange={(e) => setCode(e.target.value.toLowerCase())} />
        </Field>
        <FormGrid>
          <Field label={t('moderation.review.reasons.labelAr')} error={errorFor(save.error, 'label_ar')}>
            <TextInput dir="rtl" value={ar} maxLength={200} onChange={(e) => setAr(e.target.value)} />
          </Field>
          <Field label={t('moderation.review.reasons.labelEn')} error={errorFor(save.error, 'label_en')}>
            <TextInput dir="ltr" value={en} maxLength={200} onChange={(e) => setEn(e.target.value)} />
          </Field>
        </FormGrid>
        <Field label={t('moderation.review.reasons.order')} error={errorFor(save.error, 'display_order')}>
          <TextInput type="number" inputMode="numeric" min={0} step={1} value={order} onChange={(e) => setOrder(e.target.value)} className="w-32" />
        </Field>
        {existing && (
          <Toggle checked={active} onChange={setActive} label={t('moderation.review.reasons.active')} hint={t('moderation.review.reasons.activeHint')} />
        )}
        <FormError error={save.error} except={['code', 'label_ar', 'label_en', 'display_order']} />
        <button type="submit" hidden />
      </form>
    </Dialog>
  );
}
