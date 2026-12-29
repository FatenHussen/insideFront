import { useId, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { api } from '@/api';
import type { DiscountInput, SpecialDiscount } from '@/api/modules/commerce';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, Select, TextArea, TextInput } from '@/components/ui/Form';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { isoDay } from '../shared/forms';
import { OrganizationPicker, PackageVersionSelect, usePackageCatalog, versionLabel, type PickedTarget } from '../shared/Pickers';

export function DiscountsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canCreate = can(usePermissions(), 'discounts.create');
  const catalog = usePackageCatalog();
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const [revoking, setRevoking] = useState<SpecialDiscount | null>(null);
  const q = useQuery({
    queryKey: ['discounts', page],
    queryFn: () => api.commerce.discounts({ page }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: (id: string) => api.commerce.revokeDiscount(id),
    onSuccess: () => { setRevoking(null); void qc.invalidateQueries({ queryKey: ['discounts'] }); },
  });
  const value = (r: SpecialDiscount) => (r.discount_type === 'percentage' ? `${Number(r.percentage)}%` : fmtAmount(r.amount, r.amount_currency ?? 'USD'));
  return (
    <>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        toolbarEnd={canCreate && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('commerce.discounts.create')}</Button>}
        columns={[
          { key: 'org', header: t('commerce.cols.organization'), cell: (r) => <bdi dir="ltr" title={r.organization_id} className="font-mono text-[12.5px] text-ink-700">{r.organization_id.slice(0, 8)}</bdi> },
          { key: 'version', header: t('commerce.cols.package'), cell: (r) => { const o = catalog.find(r.package_version_id); return o ? versionLabel(o) : <bdi dir="ltr" className="font-mono text-[12.5px]">{r.package_version_id.slice(0, 8)}</bdi>; } },
          { key: 'type', header: t('commerce.discountType'), cell: (r) => <span className="num">{value(r)}</span> },
          { key: 'uses', header: t('commerce.uses'), cell: (r) => <span className="num">{r.used_count}/{r.max_uses}</span> },
          { key: 'until', header: t('commerce.validUntil'), cell: (r) => fmtDateTime(r.valid_until) },
          {
            key: 'ok', header: t('ui.status'), cell: (r) => r.revoked_at
              ? <Badge tone="red">{t('commerce.discounts.revoked')}</Badge>
              : <Badge tone={r.is_redeemable ? 'green' : 'neutral'}>{r.is_redeemable ? t('commerce.discounts.redeemable') : t('commerce.discounts.notRedeemable')}</Badge>,
          },
          {
            key: 'act', header: t('ui.actions'), cell: (r) => !r.revoked_at && canCreate
              ? <Button size="sm" variant="danger" onClick={() => { mut.reset(); setRevoking(r); }}>{t('commerce.revoke')}</Button> : '—',
          },
        ]} />
      {creating && <DiscountDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog open={!!revoking} onClose={() => setRevoking(null)} title={t('commerce.revoke')} danger
        description={revoking && (
          <>
            <p className="num">{value(revoking)} · {t('commerce.validUntil')} {fmtDateTime(revoking.valid_until)}</p>
            <p className="mt-2">{t('commerce.discounts.revokeHint')}</p>
          </>
        )}
        confirmLabel={t('commerce.revoke')} loading={mut.isPending} error={mut.error} onConfirm={() => { if (revoking) mut.mutate(revoking.id); }} />
    </>
  );
}

/** §15.2: an offer for one office on one package version. */
function DiscountDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [org, setOrg] = useState<PickedTarget | null>(null);
  const [versionId, setVersionId] = useState('');
  const [type, setType] = useState<DiscountInput['discount_type']>('percentage');
  const [percentage, setPercentage] = useState('');
  const [amount, setAmount] = useState('');
  const [maxUses, setMaxUses] = useState('1');
  const [from, setFrom] = useState(isoDay());
  const [until, setUntil] = useState(isoDay(30));
  const [note, setNote] = useState('');
  const mut = useMutation({
    mutationFn: () => api.commerce.createDiscount({
      organization_id: org?.id ?? '',
      package_version_id: versionId,
      discount_type: type,
      ...(type === 'percentage' ? { percentage: percentage.trim() } : { amount: amount.trim(), amount_currency: 'USD' as const }),
      max_uses: Number(maxUses),
      valid_from: from,
      valid_until: until,
      note: note.trim() || null,
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['discounts'] });
      onClose();
    },
  });
  const fields = ['organization_id', 'package_version_id', 'discount_type', 'percentage', 'amount', 'amount_currency', 'max_uses', 'valid_from', 'valid_until', 'note'];

  return (
    <Dialog open onClose={onClose} size="lg" title={t('commerce.discounts.create')} description={t('commerce.discounts.createHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending} disabled={!org}>{t('common.save')}</Button>
      </>
    }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (org) mut.mutate(); }}>
        <OrganizationPicker autoFocus value={org} onChange={setOrg} error={errorFor(mut.error, 'organization_id')} />
        <PackageVersionSelect value={versionId} onChange={(id) => setVersionId(id)} error={errorFor(mut.error, 'package_version_id')} />
        <FormGrid>
          <Field label={t('commerce.discounts.type')} error={errorFor(mut.error, 'discount_type')}>
            <Select value={type} onChange={(e) => setType(e.target.value as DiscountInput['discount_type'])}>
              <option value="percentage">{t('commerce.discounts.types.percentage')}</option>
              <option value="fixed_amount">{t('commerce.discounts.types.fixed_amount')}</option>
            </Select>
          </Field>
          {type === 'percentage' ? (
            <Field label={t('commerce.discounts.percentage')} hint={t('commerce.discounts.percentageHint')} error={errorFor(mut.error, 'percentage')}>
              <TextInput dir="ltr" inputMode="decimal" required pattern="(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)" value={percentage} onChange={(e) => setPercentage(e.target.value)} />
            </Field>
          ) : (
            <Field label={t('commerce.discounts.amount')} hint={t('commerce.discounts.amountHint')} error={errorFor(mut.error, 'amount', 'amount_currency')}>
              <TextInput dir="ltr" inputMode="decimal" required pattern="\d+(\.\d{1,4})?" value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
          )}
          <Field label={t('commerce.discounts.validFrom')} error={errorFor(mut.error, 'valid_from')}>
            <TextInput type="date" required value={from} onChange={(e) => setFrom(e.target.value)} />
          </Field>
          <Field label={t('commerce.validUntil')} hint={t('commerce.discounts.validUntilHint')} error={errorFor(mut.error, 'valid_until')}>
            <TextInput type="date" required min={from ? isoDay(1, from) : undefined} value={until} onChange={(e) => setUntil(e.target.value)} />
          </Field>
          <Field label={t('commerce.discounts.maxUses')} hint={t('commerce.discounts.maxUsesHint')} error={errorFor(mut.error, 'max_uses')}>
            <TextInput type="number" inputMode="numeric" required min={1} max={1000} step={1} value={maxUses} onChange={(e) => setMaxUses(e.target.value)} />
          </Field>
        </FormGrid>
        <Field label={`${t('commerce.discounts.note')} ${t('ui.optional')}`} error={errorFor(mut.error, 'note')}>
          <TextArea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
        </Field>
        <FormError error={mut.error} except={fields} />
      </form>
    </Dialog>
  );
}
