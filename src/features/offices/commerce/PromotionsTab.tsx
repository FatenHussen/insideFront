import { useId, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Plus } from 'lucide-react';
import { api } from '@/api';
import type { Promotion, PromotionInput } from '@/api/modules/commerce';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, FormGrid, Select, TextArea, TextInput } from '@/components/ui/Form';
import { fmtDateTime } from '@/lib/format';
import { isoDay } from '../shared/forms';
import { ListingPicker, OrganizationPicker, type PickedTarget } from '../shared/Pickers';
import { ListingCell, OrganizationCell } from './SummaryCells';

const STATUSES = ['active', 'scheduled', 'ended', 'cancelled'] as const;
const STATUS_TONE: Record<Promotion['status'], Tone> = { active: 'green', scheduled: 'sky', ended: 'neutral', cancelled: 'red' };

export function PromotionsTab() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canActivate = can(usePermissions(), 'promotions.activate_manually');
  const [page, setPage] = useState(1);
  const [source, setSource] = useState('');
  const [status, setStatus] = useState('');
  const [creating, setCreating] = useState(false);
  const [cancelId, setCancelId] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['promotions', { page, source, status }],
    queryFn: () => api.commerce.promotions({ page, source: source || undefined, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: (reason: string) => api.commerce.cancelPromotion(cancelId!, reason),
    onSuccess: () => { setCancelId(null); void qc.invalidateQueries({ queryKey: ['promotions'] }); },
  });
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('commerce.source')} value={source} onChange={(v) => { setSource(v); setPage(1); }}
          options={[{ value: 'manual', label: t('commerce.sources.manual') }, { value: 'paid', label: t('commerce.sources.paid') }]} />
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={STATUSES.map((s) => ({ value: s, label: t(`commerce.promotions.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        toolbarEnd={canActivate && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('commerce.promotions.create')}</Button>}
        columns={[
          {
            key: 'target', header: t('commerce.cols.target'), cell: (r) => (
              <span className="flex flex-wrap items-center gap-1.5">{t(`commerce.promotions.targetTypes.${r.target_type}`)} ·{' '}
                {r.target_type === 'listing' ? <ListingCell id={r.target_id} listing={r.listing} /> : <OrganizationCell id={r.target_id} organization={r.organization} />}</span>
            ),
          },
          { key: 'place', header: t('commerce.placement'), cell: (r) => t(`commerce.promotions.placements.${r.placement}`, { defaultValue: r.placement }) },
          { key: 'src', header: t('commerce.source'), cell: (r) => t(`commerce.sources.${r.source}`) },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge tone={STATUS_TONE[r.status] ?? 'neutral'}>{t(`commerce.promotions.status.${r.status}`, { defaultValue: r.status })}</Badge> },
          { key: 'start', header: t('commerce.cols.startsAt'), cell: (r) => fmtDateTime(r.starts_at) },
          { key: 'end', header: t('commerce.endsAt'), cell: (r) => fmtDateTime(r.ends_at) },
          {
            key: 'act', header: t('ui.actions'), cell: (r) => (r.status === 'active' || r.status === 'scheduled') && canActivate
              ? <Button size="sm" variant="danger" onClick={() => { mut.reset(); setCancelId(r.id); }}>{t('commerce.cancel')}</Button> : '—',
          },
        ]} />
      {creating && <PromotionDialog onClose={() => setCreating(false)} />}
      <ConfirmDialog open={!!cancelId} onClose={() => setCancelId(null)} title={t('commerce.cancel')} reason="required" danger
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}

/** §16.2: a manual promotion of an office or a public listing, from today or later. */
function PromotionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const formId = useId();
  const [targetType, setTargetType] = useState<PromotionInput['target_type']>('organization');
  const [target, setTarget] = useState<PickedTarget | null>(null);
  const [placement, setPlacement] = useState<PromotionInput['placement']>('home');
  const [startsAt, setStartsAt] = useState('');
  const [days, setDays] = useState('7');
  const [reason, setReason] = useState('');
  const mut = useMutation({
    mutationFn: () => api.commerce.activatePromotion({
      target_type: targetType,
      target_id: target?.id ?? '',
      placement,
      ...(startsAt ? { starts_at: startsAt } : {}),
      duration_days: Number(days),
      reason: reason.trim(),
    }),
    onSuccess: () => {
      void qc.invalidateQueries({ queryKey: ['promotions'] });
      onClose();
    },
  });
  const fields = ['target_type', 'target_id', 'placement', 'starts_at', 'duration_days', 'reason'];
  const TargetPicker = targetType === 'organization' ? OrganizationPicker : ListingPicker;

  return (
    <Dialog open onClose={onClose} size="lg" title={t('commerce.promotions.create')} description={t('commerce.promotions.createHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending} disabled={!target}>{t('commerce.promotions.create')}</Button>
      </>
    }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (target) mut.mutate(); }}>
        <FormGrid>
          <Field label={t('commerce.promotions.targetType')} error={errorFor(mut.error, 'target_type')}>
            <Select value={targetType} onChange={(e) => { setTargetType(e.target.value as PromotionInput['target_type']); setTarget(null); }}>
              <option value="organization">{t('commerce.promotions.targetTypes.organization')}</option>
              <option value="listing">{t('commerce.promotions.targetTypes.listing')}</option>
            </Select>
          </Field>
          <Field label={t('commerce.placement')} error={errorFor(mut.error, 'placement')}>
            <Select value={placement} onChange={(e) => setPlacement(e.target.value as PromotionInput['placement'])}>
              <option value="home">{t('commerce.promotions.placements.home')}</option>
              <option value="search">{t('commerce.promotions.placements.search')}</option>
            </Select>
          </Field>
        </FormGrid>
        <TargetPicker key={targetType} value={target} onChange={setTarget} error={errorFor(mut.error, 'target_id')} />
        <FormGrid>
          <Field label={`${t('commerce.promotions.startsAt')} ${t('ui.optional')}`} hint={t('commerce.promotions.startsHint')} error={errorFor(mut.error, 'starts_at')}>
            <TextInput type="date" min={isoDay()} value={startsAt} onChange={(e) => setStartsAt(e.target.value)} />
          </Field>
          <Field label={t('commerce.promotions.days')} hint={t('commerce.promotions.daysHint')} error={errorFor(mut.error, 'duration_days')}>
            <TextInput type="number" inputMode="numeric" required min={1} max={365} step={1} value={days} onChange={(e) => setDays(e.target.value)} />
          </Field>
        </FormGrid>
        <Field label={t('common.reason')} error={errorFor(mut.error, 'reason')}>
          <TextArea required minLength={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError error={mut.error} except={fields} />
      </form>
    </Dialog>
  );
}
