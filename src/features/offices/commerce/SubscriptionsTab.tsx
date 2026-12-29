import { useId, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { CalendarClock, History, Plus } from 'lucide-react';
import { api } from '@/api';
import type { Subscription } from '@/api/modules/commerce';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { errorFor, FormError, TextArea, TextInput } from '@/components/ui/Form';
import { Empty, ErrorState, Loading } from '@/components/ui/States';
import { Banner, GUTTER, Prop, SectionHeader } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';
import { OrganizationPicker, PackageVersionSelect, type PickedTarget } from '../shared/Pickers';

const STATUSES = ['active', 'scheduled', 'expired', 'cancelled'] as const;
const STATUS_TONE: Record<string, Tone> = { active: 'green', scheduled: 'sky', expired: 'neutral', cancelled: 'red' };

export function SubscriptionsTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <SubscriptionDetail id={id} />;
  return <SubscriptionIndex />;
}

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{t(`commerce.subscriptions.status.${status}`, { defaultValue: status })}</Badge>;
}

const packageName = (sub: Subscription, en: boolean) => (en ? sub.package.name_en : sub.package.name_ar) ?? sub.package.name_ar ?? sub.package.name_en ?? '—';
const priceOf = (sub: Subscription) => (sub.price ? fmtAmount(sub.price.amount, sub.price.currency) : '—');

function SubscriptionIndex() {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const canActivate = can(usePermissions(), 'subscriptions.activate_manually');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [activating, setActivating] = useState(false);
  const q = useQuery({
    queryKey: ['subscriptions', { page, status }],
    queryFn: () => api.commerce.subscriptions({ page, status: status || undefined }),
    placeholderData: keepPreviousData,
  });
  const en = i18n.language === 'en';
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={STATUSES.map((s) => ({ value: s, label: t(`commerce.subscriptions.status.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/subscriptions/${r.id}`)} empty={t('ui.noResults')}
        toolbarEnd={canActivate && <Button size="sm" variant="primary" onClick={() => setActivating(true)}><Plus />{t('commerce.subscriptions.activate')}</Button>}
        columns={[
          { key: 'org', header: t('commerce.cols.organization'), cell: (r) => <bdi dir="ltr" title={r.organization_id} className="font-mono text-[12.5px] text-ink-700">{r.organization_id.slice(0, 8)}</bdi> },
          { key: 'pkg', header: t('commerce.cols.package'), cell: (r) => `${packageName(r, en)}${r.package.version_number ? ` · v${r.package.version_number}` : ''}` },
          { key: 'status', header: t('ui.status'), cell: (r) => <StatusBadge status={r.status} /> },
          { key: 'origin', header: t('commerce.cols.origin'), cell: (r) => t(`commerce.subscriptions.origins.${r.origin}`, { defaultValue: r.origin }) },
          { key: 'price', header: t('commerce.price'), cell: (r) => <span className="num">{priceOf(r)}</span> },
          { key: 'end', header: t('commerce.endsAt'), cell: (r) => fmtDateTime(r.ends_at) },
        ]} />
      {activating && <ManualActivationDialog onClose={() => setActivating(false)} />}
    </>
  );
}

/** §14.2: starts an active, manual-origin subscription now. */
function ManualActivationDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const formId = useId();
  const [org, setOrg] = useState<PickedTarget | null>(null);
  const [versionId, setVersionId] = useState('');
  const [days, setDays] = useState('');
  const [daysEdited, setDaysEdited] = useState(false);
  const [reason, setReason] = useState('');
  const mut = useMutation({
    mutationFn: () => api.commerce.activateManually({
      organization_id: org?.id ?? '', package_version_id: versionId, duration_days: Number(days), reason: reason.trim(),
    }),
    onSuccess: (sub) => {
      void qc.invalidateQueries({ queryKey: ['subscriptions'] });
      onClose();
      navigate(`/offices/subscriptions/${sub.id}`);
    },
  });
  const fields = ['organization_id', 'package_version_id', 'duration_days', 'reason'];

  return (
    <Dialog open onClose={onClose} size="lg" title={t('commerce.subscriptions.activate')} description={t('commerce.subscriptions.activateHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" type="submit" form={formId} loading={mut.isPending} disabled={!org}>{t('commerce.subscriptions.activate')}</Button>
      </>
    }>
      <form id={formId} className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (org) mut.mutate(); }}>
        <OrganizationPicker autoFocus value={org} onChange={setOrg} error={errorFor(mut.error, 'organization_id')} />
        <PackageVersionSelect value={versionId} error={errorFor(mut.error, 'package_version_id')}
          onChange={(id, option) => {
            setVersionId(id);
            if (!daysEdited && option) setDays(String(option.version.duration_days));
          }} />
        <Field label={t('commerce.subscriptions.days')} hint={t('commerce.subscriptions.daysHint')} error={errorFor(mut.error, 'duration_days')}>
          <TextInput type="number" inputMode="numeric" required min={1} max={3650} step={1} value={days}
            onChange={(e) => { setDays(e.target.value); setDaysEdited(true); }} />
        </Field>
        <Field label={t('common.reason')} error={errorFor(mut.error, 'reason')}>
          <TextArea required minLength={3} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <FormError error={mut.error} except={fields} />
      </form>
    </Dialog>
  );
}

function SubscriptionDetail({ id }: { id: string }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['subscriptions', id], queryFn: () => api.commerce.subscription(id) });
  const [cancel, setCancel] = useState(false);
  const mut = useMutation({
    mutationFn: (reason: string) => api.commerce.cancelScheduledChange(id, reason),
    onSuccess: () => { setCancel(false); void qc.invalidateQueries({ queryKey: ['subscriptions'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const en = i18n.language === 'en';
  const sub = q.data.subscription;
  const change = sub.scheduled_change;
  const counters = sub.counters;
  const usedOf = (c: { used: number; total: number }) => t('commerce.subscriptions.usedOf', { used: c.used, total: c.total });

  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink-950">{q.data.organization?.commercial_name ?? sub.organization_id}</h2>
            <StatusBadge status={sub.status} />
          </div>
          <p className="text-[13px] text-ink-500">
            {packageName(sub, en)}{sub.package.version_number ? ` · v${sub.package.version_number}` : ''}
            {' · '}{t(`commerce.subscriptions.origins.${sub.origin}`, { defaultValue: sub.origin })}
          </p>
        </div>
        {change && can(permissions, 'subscriptions.activate_manually') && (
          <Button size="sm" variant="danger" onClick={() => { mut.reset(); setCancel(true); }}>{t('commerce.cancelScheduled')}</Button>
        )}
      </div>
      {change && (
        <div className={cn('pt-4', GUTTER)}>
          <Banner tone="amber" compact icon={<CalendarClock />}>
            {t('commerce.scheduled')}: {en ? change.name_en : change.name_ar} · {fmtDateTime(change.effective_at)}
          </Banner>
        </div>
      )}
      <dl className={cn('grid gap-x-8 py-5 sm:grid-cols-2', GUTTER)}>
        <Prop label={t('commerce.price')}><span className="num">{priceOf(sub)}</span></Prop>
        <Prop label={t('commerce.duration')}><span className="num">{sub.duration_days ?? '—'}</span></Prop>
        <Prop label={t('commerce.subscriptions.startsAt')}>{fmtDateTime(sub.starts_at)}</Prop>
        <Prop label={t('commerce.endsAt')}>{fmtDateTime(sub.ends_at)}</Prop>
        <Prop label={t('commerce.subscriptions.daysRemaining')}><span className="num">{sub.days_remaining ?? '—'}</span></Prop>
        {counters && <Prop label={t('commerce.listingLimit')}><span className="num">{counters.listing_limit}</span></Prop>}
        {counters && <Prop label={t('commerce.subscriptions.featuredCredit')}><span className="num">{usedOf(counters.featured_credit)}</span></Prop>}
        {counters && <Prop label={t('commerce.subscriptions.socialQuota')}><span className="num">{usedOf(counters.social_publication_quota)}</span></Prop>}
        {sub.features && <Prop label={t('commerce.subscriptions.verifiedBadge')}>{sub.features.verified_badge ? t('ui.yes') : t('ui.no')}</Prop>}
        {sub.features && <Prop label={t('commerce.subscriptions.searchPriority')}>{sub.features.search_priority ? t('ui.yes') : t('ui.no')}</Prop>}
      </dl>

      <SectionHeader icon={<History />} title={t('commerce.subscriptions.events')} />
      {q.data.events.length === 0 ? <Empty message={t('commerce.subscriptions.noEvents')} className="py-8" /> : (
        <ul className={cn('divide-y divide-line border-t border-line pb-6', GUTTER)}>
          {q.data.events.map((ev) => {
            const details = Object.entries(ev.metadata ?? {})
              .map(([k, v]) => `${k}: ${v !== null && typeof v === 'object' ? JSON.stringify(v) : String(v)}`).join(' · ');
            return (
              <li key={ev.id} className="flex flex-wrap items-start justify-between gap-x-4 gap-y-1 py-2.5 text-[13px]">
                <div className="min-w-0">
                  <p className="font-medium text-ink-950">
                    {t(`commerce.subscriptions.eventNames.${ev.event.replace(/^subscription\./, '')}`, { defaultValue: ev.event })}
                    <span className="ms-2 text-xs font-normal text-ink-500">{t(`commerce.subscriptions.actors.${ev.actor_type ?? 'system'}`, { defaultValue: ev.actor_type ?? '' })}</span>
                  </p>
                  {details && <p className="mt-0.5 break-words text-xs text-ink-500">{details}</p>}
                </div>
                <span className="num shrink-0 text-xs text-ink-500">{fmtDateTime(ev.occurred_at)}</span>
              </li>
            );
          })}
        </ul>
      )}

      {mut.isError && isGated(mut.error) && <GatedNotice phase="D2" flag="INSIDE_FEATURE_SUBSCRIPTION_CHANGES" />}
      <ConfirmDialog open={cancel} onClose={() => setCancel(false)} title={t('commerce.cancelScheduled')} reason="required" danger
        description={t('commerce.subscriptions.cancelScheduledHint')}
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
    </>
  );
}
