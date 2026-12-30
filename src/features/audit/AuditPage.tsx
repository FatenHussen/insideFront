import { useEffect, useState } from 'react';
import { Navigate, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertCircle, ArrowRight, Lock, ScrollText, X } from 'lucide-react';
import { api } from '@/api';
import type { AuditLogEntry, Paginated, SensitiveAccessEntry } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ExportButton } from '@/components/ui/ExportButton';
import { Banner, CELL, PaneToolbar } from '@/components/ui/Section';
import { FilterBar } from '@/components/ui/Filters';
import { inputClass } from '@/components/ui/Dialog';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { Avatar } from '@/components/ui/Avatar';
import { Pager } from '@/components/ui/Pager';
import { Empty, ErrorState, SkeletonList } from '@/components/ui/States';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

type Kind = 'action' | 'access';

/** Event types from DASHBOARD_API.md appendix B, offered as suggestions (the filter is an exact match). */
const EVENT_TYPES = [
  'staff.login_succeeded', 'staff.login_failed', 'staff.login_rate_limited', 'staff.logout', 'staff.mfa_enrollment_started',
  'staff.mfa_verification_succeeded', 'staff.mfa_verification_failed', 'staff.password_changed',
  'staff.created', 'staff.updated', 'staff.suspended', 'staff.reactivated', 'staff.roles_assigned', 'staff.sessions_revoked', 'staff.mfa_reset',
  'staff.bootstrap_created', 'staff.invited', 'staff.invitation_resent', 'staff.invitation_revoked', 'staff.invitation_accepted',
  'role.created', 'role.updated', 'role.deleted', 'role.permissions_changed',
  'customer.account_created', 'customer.login_success', 'customer.profile_updated', 'customer.phone_changed', 'customer.deletion_requested',
  'customer.session_revoked', 'customer.suspended', 'customer.reactivated', 'customer.phone_revealed',
  'otp.rate_limit_exceeded', 'otp.verification_locked', 'otp.delivery_unavailable',
  'organization.registered', 'organization.profile_updated', 'organization.verification_submitted', 'organization.verification_decided',
  'organization.document_accessed', 'organization.suspended', 'organization.reactivated', 'organization.closed_by_account_deletion',
  'organization.profile_change_decided', 'organization.document_requirement_created', 'organization.document_requirement_updated',
  'organization.capability_decided', 'organization.capability_document_accessed',
  'catalog.created', 'catalog.updated', 'catalog.attribute_mapping_changed',
  'subscription_package.created', 'subscription_package.updated', 'subscription_package_version.drafted', 'subscription_package_version.updated',
  'subscription_package_version.published', 'subscription.trial_claimed', 'subscription.activated_manually', 'subscription.downgrade_scheduled',
  'subscription.downgrade_cancelled',
  'special_discount.created', 'special_discount.revoked', 'promotion.activated_manually', 'promotion.activated_by_payment', 'promotion.cancelled',
  'brokerage_terms.drafted', 'brokerage_terms.updated', 'brokerage_terms.published', 'brokerage_terms.draft_deleted', 'brokerage_terms.accepted',
  'settings.authentication.updated', 'settings.support_contact_updated', 'exchange_rate.created', 'audit.exported',
  'listing.review_decided', 'listing.reports_resolved', 'listing.duplicate_decided', 'rejection_reason.created', 'rejection_reason.updated',
  'listing.original_image_accessed', 'listing.hidden_by_staff', 'listing.unhidden_by_staff', 'listing.transferred_to_office',
  'listing.settings_updated', 'listing.contact_task_resolved',
  'property_request.accepted', 'property_request.rejected', 'property_request.merged', 'property_request.assigned', 'property_request.note_added',
  'property_request.closed', 'property_request.offers_sent', 'property_request_settings.updated',
  'inquiry.created', 'inquiry.assigned', 'inquiry.auto_assigned', 'inquiry.stage_changed', 'deal.recorded', 'commission.recorded',
  'commission.collected', 'commission.adjusted', 'commission.collection_reversed', 'inquiry.seeker_phone_revealed', 'inquiry.owner_phone_revealed',
  'brokerage_report.exported',
  'service_request.claimed', 'service_request.assigned', 'service_request.status_changed', 'service_request.rescheduled',
  'service_request.note_added', 'service_request.requester_phone_revealed', 'service_type.created', 'service_type.updated', 'service_type.deleted',
  'banner.created', 'banner.updated', 'banner.image_replaced', 'banner.deleted', 'app_screen.updated', 'app_screen.image_replaced',
  'content.faq_created', 'content.faq_updated', 'content.faq_deleted', 'content.legal_page_created', 'content.legal_page_updated',
  'content.legal_page_published', 'content.legal_page_deleted',
  'campaign.created', 'campaign.updated', 'campaign.scheduled', 'campaign.cancelled', 'analytics.exported',
  'social_publication.requested', 'social_publication.scheduled', 'social_publication.published',
  'payment.succeeded', 'payment.exported', 'payment.reconciled', 'payment.fulfilment_failed', 'payment.fulfilment_retried',
  'payment.settings_updated', 'payment.method_qr_replaced', 'payment.method_qr_removed', 'payment.transfer_receipt_submitted',
  'payment.transfer_approved', 'payment.transfer_rejected',
  'investment.project_draft_created', 'investment.project_draft_updated', 'investment.project_media_added', 'investment.project_media_removed',
  'investment.project_published_as_inside', 'investment.project_unit_availability_changed', 'investment.progress_update_published',
  'investment.opportunity_draft_created', 'investment.opportunity_draft_updated', 'investment.opportunity_file_added',
  'investment.opportunity_file_removed', 'investment.opportunity_published_as_inside', 'investment.review_decided',
  'investment.interests_exported', 'investment.interest_phone_revealed', 'investment.disclaimer_published',
];
const TARGET_TYPES = [
  'customer', 'staff_user', 'role', 'organization', 'organization_document', 'organization_capability_document', 'listing', 'listing_image',
  'property_request', 'inquiry', 'service_request', 'banner', 'campaign', 'payment', 'investment_interest',
];
const ACCESS_FIELDS = ['phone', 'file', 'original'] as const;

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** URL query key → API filter. Kept in the URL so a filtered view can be shared or reloaded. */
const PARAMS = { event: 'event_type', actor: 'actor_id', ttype: 'target_type', tid: 'target_id', field: 'field', from: 'from', to: 'to' } as const;
type Filters = Partial<Record<(typeof PARAMS)[keyof typeof PARAMS], string>>;

/**
 * Reads the filters from the URL and drops the ones the API would reject:
 * a malformed UUID (422) or a date range that ends before it starts.
 */
function useFilters(kind: Kind) {
  const [search, setSearch] = useSearchParams();
  const raw = Object.fromEntries(Object.entries(PARAMS).map(([k, api]) => [api, search.get(k)?.trim() || undefined])) as Filters;
  const badUuid = [raw.actor_id, raw.target_id].some((v) => v && !UUID.test(v));
  const badRange = !!(raw.from && raw.to && raw.to < raw.from);
  const applied: Filters = {
    event_type: kind === 'action' ? raw.event_type : undefined,
    actor_id: raw.actor_id && UUID.test(raw.actor_id) ? raw.actor_id : undefined,
    target_type: raw.target_type,
    target_id: raw.target_id && UUID.test(raw.target_id) ? raw.target_id : undefined,
    field: kind === 'access' ? raw.field : undefined,
    from: raw.from && DAY.test(raw.from) && !badRange ? raw.from : undefined,
    to: raw.to && DAY.test(raw.to) && !badRange ? raw.to : undefined,
  };
  const set = (key: keyof typeof PARAMS, value: string) => setSearch((prev) => {
    const next = new URLSearchParams(prev);
    if (value.trim()) next.set(key, value.trim()); else next.delete(key);
    return next;
  }, { replace: true });
  const clear = () => setSearch({}, { replace: true });
  const any = Object.keys(PARAMS).some((k) => search.has(k));
  return { raw, applied, badUuid, badRange, set, clear, any };
}

const strip = (f: Filters) => Object.fromEntries(Object.entries(f).filter(([, v]) => v !== undefined)) as Filters;

/** Read-only by design: the UI offers no edit or delete affordance (FR-ADM-12 م.ق-3). */
export function AuditPage() {
  const { kind } = useParams<{ kind: Kind }>();
  if (kind !== 'action' && kind !== 'access') return <Navigate to="/audit/action" replace />;
  return <AuditView key={kind} kind={kind} />;
}

function AuditView({ kind }: { kind: Kind }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const filters = useFilters(kind);
  const params = strip(filters.applied);
  const { event_type, field, ...common } = params;

  return (
    <>
      <PageHeader
        icon={ScrollText}
        title={t('audit.title')}
        subtitle={t('audit.subtitle')}
        meta={<Badge tone="neutral"><Lock className="size-3" aria-hidden />{t('audit.readOnly')}</Badge>}
        actions={can(permissions, 'audit.export') ? (
          <span title={t('audit.filters.exportHint')}>
            <ExportButton run={() => kind === 'action' ? api.audit.exportActions({ ...common, event_type }) : api.audit.exportAccess({ ...common, field })} />
          </span>
        ) : undefined}
        tabs={<TabLinks items={(['action', 'access'] as const).map((k) => ({ to: `/audit/${k}`, label: t(`audit.kinds.${k}`) }))} />}
      />
      <AuditFilterBar kind={kind} filters={filters} />
      {/* Keyed so the page number resets when a filter changes. */}
      <AuditLog key={JSON.stringify(params)} kind={kind} params={params} />
    </>
  );
}

function AuditFilterBar({ kind, filters }: { kind: Kind; filters: ReturnType<typeof useFilters> }) {
  const { t } = useTranslation();
  const staff = useStaffDirectory();
  const { raw, set } = filters;
  const box = cn(inputClass, 'h-9 w-auto py-0');
  return (
    <>
      <FilterBar>
        {kind === 'action' && (
          <TextFilter label={t('audit.filters.event')} placeholder={t('audit.filters.eventHint')} value={raw.event_type ?? ''}
            onCommit={(v) => set('event', v)} list="audit-events" className="sm:w-64" />
        )}
        {staff.members ? (
          <select aria-label={t('audit.filters.actor')} title={t('audit.filters.actor')} className={cn(box, 'pe-8')}
            value={raw.actor_id ?? ''} onChange={(e) => set('actor', e.target.value)}>
            <option value="">{t('audit.filters.anyActor')}</option>
            {raw.actor_id && !staff.members.some((m) => m.id === raw.actor_id) && <option value={raw.actor_id}>{raw.actor_id.slice(0, 8)}</option>}
            {staff.members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}
          </select>
        ) : (
          <TextFilter label={t('audit.filters.actorId')} value={raw.actor_id ?? ''} onCommit={(v) => set('actor', v)} className="sm:w-72" />
        )}
        <TextFilter label={t('audit.filters.targetType')} value={raw.target_type ?? ''} onCommit={(v) => set('ttype', v)} list="audit-targets" className="sm:w-48" />
        <TextFilter label={t('audit.filters.targetId')} value={raw.target_id ?? ''} onCommit={(v) => set('tid', v)} className="sm:w-72" />
        {kind === 'access' && (
          <select aria-label={t('audit.filters.field')} title={t('audit.filters.field')} className={cn(box, 'pe-8')}
            value={raw.field ?? ''} onChange={(e) => set('field', e.target.value)}>
            <option value="">{`${t('audit.filters.field')}: ${t('ui.all')}`}</option>
            {ACCESS_FIELDS.map((f) => <option key={f} value={f}>{t(`audit.fields.${f}`)}</option>)}
          </select>
        )}
        <label className="flex items-center gap-1.5 text-xs text-ink-600">
          {t('audit.filters.from')}
          <input type="date" className={box} value={raw.from ?? ''} max={raw.to} onChange={(e) => set('from', e.target.value)} />
        </label>
        <label className="flex items-center gap-1.5 text-xs text-ink-600">
          {t('audit.filters.to')}
          <input type="date" className={box} value={raw.to ?? ''} min={raw.from} onChange={(e) => set('to', e.target.value)} />
        </label>
        {filters.any && (
          <Button size="sm" variant="ghost" onClick={filters.clear}><X />{t('audit.filters.clear')}</Button>
        )}
        <datalist id="audit-events">{EVENT_TYPES.map((e) => <option key={e} value={e} />)}</datalist>
        <datalist id="audit-targets">{TARGET_TYPES.map((e) => <option key={e} value={e} />)}</datalist>
      </FilterBar>
      {(filters.badUuid || filters.badRange) && (
        <Banner tone="amber" icon={<AlertCircle />} compact>
          {[filters.badRange && t('audit.filters.badRange'), filters.badUuid && t('audit.filters.badUuid')].filter(Boolean).join(' ')}
        </Banner>
      )}
    </>
  );
}

/** A text filter applied on Enter or when focus leaves it, so each keystroke does not query the log. */
function TextFilter({ label, value, onCommit, placeholder, list, className }: {
  label: string; value: string; onCommit: (v: string) => void; placeholder?: string; list?: string; className?: string;
}) {
  const [text, setText] = useState(value);
  useEffect(() => { setText(value); }, [value]);
  const commit = () => { if (text.trim() !== value) onCommit(text); };
  return (
    <input type="search" dir="ltr" aria-label={label} title={label} placeholder={placeholder ?? label} list={list} value={text}
      className={cn(inputClass, 'h-9 w-full py-0 font-mono text-xs placeholder:font-sans rtl:placeholder:text-right', className)}
      onChange={(e) => { setText(e.target.value); if (!e.target.value) onCommit(''); }}
      onBlur={commit} onKeyDown={(e) => { if (e.key === 'Enter') commit(); }} />
  );
}

const shortId = (id: string | null) => (id ? id.slice(0, 8) : '—');

function AuditLog({ kind, params }: { kind: Kind; params: Filters }) {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { event_type, field, ...common } = params;
  const q = useQuery<Paginated<AuditLogEntry | SensitiveAccessEntry>>({
    queryKey: ['audit', kind, params, page],
    queryFn: () => (kind === 'action' ? api.audit.actions({ ...common, event_type, page }) : api.audit.access({ ...common, field, page })),
    placeholderData: keepPreviousData,
  });
  const staff = useStaffDirectory();

  const actor = (type: string, id: string | null) => {
    if (type === 'staff_user') return staff.name(id) ?? t('audit.actorTypes.staff_user', { id: shortId(id) });
    return t(`audit.actorTypes.${type}`, { id: shortId(id), defaultValue: `${type} ${shortId(id)}` });
  };

  const cols = kind === 'action' ? ['at', 'actor', 'event', 'target', 'change'] as const : ['at', 'actor', 'target', 'field', 'purpose'] as const;

  return (
    <div className="flex flex-1 flex-col">
      {q.isPending ? <SkeletonList rows={10} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
        !q.data.data.length ? <Empty icon={<ScrollText />} className="flex-1" /> : (
          <>
            <PaneToolbar sticky={false}>
              <span className="font-medium text-ink-700">{t(`audit.kinds.${kind}`)}</span>
              <span className="flex items-center gap-3">
                <span className="num">{t('common.total', { n: fmtNumber(q.data.meta.total) })}</span>
                <Pager meta={q.data.meta} onChange={setPage} disabled={q.isFetching} />
              </span>
            </PaneToolbar>
            {/* Horizontal scroll only on narrow screens, so the header stays sticky on desktop. */}
            <div className={cn('overflow-x-auto lg:overflow-visible', q.isPlaceholderData && 'opacity-60')}>
              <table className="data-table stack-table w-full bg-surface text-[13.5px]">
                <thead className="sticky top-0 z-10 bg-surface/95 text-xs text-ink-500 backdrop-blur-md">
                  <tr>
                    {cols.map((c) => (
                      <th key={c} className={cn('whitespace-nowrap py-2.5 text-start font-medium shadow-[inset_0_-1px_0_var(--color-line)]', CELL)}>{t(`audit.cols.${c}`)}</th>
                    ))}
                  </tr>
                </thead>
                <tbody className="rows-in divide-y divide-line border-b border-line">
                  {q.data.data.map((e) => {
                    const who = actor(e.actor_type, e.actor_id);
                    return (
                      <tr key={e.id} className="align-top transition-colors hover:bg-ink-100/40">
                        <td className={cn('num whitespace-nowrap py-3 text-xs text-ink-500', CELL)}>{fmtDateTime(e.occurred_at)}</td>
                        <td data-label={t(`audit.cols.${cols[1]}`)} className={cn('whitespace-nowrap py-3', CELL)}>
                          <span className="flex items-center gap-2 font-medium text-ink-950"><Avatar name={who} size="xs" /><bdi>{who}</bdi></span>
                        </td>
                        {'event_type' in e ? (
                          <>
                            <td data-label={t(`audit.cols.${cols[2]}`)} className={cn('py-3', CELL)}><Code>{e.event_type}</Code></td>
                            <td data-label={t(`audit.cols.${cols[3]}`)} className={cn('py-3', CELL)}><Target type={e.target_type} id={e.target_id} /></td>
                            <td data-label={t(`audit.cols.${cols[4]}`)} className={cn('py-3', CELL)}><Change entry={e} /></td>
                          </>
                        ) : (
                          <>
                            <td data-label={t(`audit.cols.${cols[2]}`)} className={cn('py-3', CELL)}><Target type={e.target_type} id={e.target_id} /></td>
                            <td data-label={t(`audit.cols.${cols[3]}`)} className={cn('whitespace-nowrap py-3 text-ink-800', CELL)}>{t(`audit.fields.${e.field}`, { defaultValue: e.field })}</td>
                            <td data-label={t(`audit.cols.${cols[4]}`)} className={cn('max-w-md py-3 text-ink-800', CELL)}><bdi>{e.purpose ?? '—'}</bdi></td>
                          </>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
    </div>
  );
}

function Code({ children }: { children: string }) {
  return <bdi dir="ltr" className="num rounded-md bg-ink-100 px-1.5 py-0.5 font-mono text-xs text-ink-700">{children}</bdi>;
}

function Target({ type, id }: { type: string | null; id: string | null }) {
  if (!type) return <span className="text-ink-400">—</span>;
  return (
    <span dir="ltr" className="num inline-flex items-center gap-1.5 whitespace-nowrap text-xs text-ink-700">
      <span className="font-medium">{type}</span><span className="text-ink-400" title={id ?? undefined}>{shortId(id)}</span>
    </span>
  );
}

const show = (v: unknown) => (v === null || v === undefined ? '—' : typeof v === 'object' ? JSON.stringify(v) : String(v));

/** before → after per changed key; metadata when the event changed nothing. */
function Change({ entry }: { entry: AuditLogEntry }) {
  const keys = [...new Set([...Object.keys(entry.before_values), ...Object.keys(entry.after_values)])];
  if (!keys.length) {
    const meta = Object.entries(entry.metadata);
    if (!meta.length) return <span className="text-ink-400">—</span>;
    return (
      <span className="flex flex-wrap gap-1.5 text-xs" dir="ltr">
        {meta.map(([k, v]) => <span key={k} className="rounded-md bg-ink-100/70 px-1.5 py-0.5 text-ink-700"><span className="text-ink-500">{k}:</span> {show(v)}</span>)}
      </span>
    );
  }
  return (
    <span className="flex flex-col gap-1 text-xs" dir="ltr">
      {keys.map((k) => (
        <span key={k} className="inline-flex flex-wrap items-center gap-1.5">
          <span className="text-ink-500">{k}</span>
          <span className="rounded-md bg-red-100/60 px-1.5 py-0.5 text-red-700">{show(entry.before_values[k])}</span>
          <ArrowRight className="size-3 text-ink-400" aria-hidden />
          <span className="rounded-md bg-green-50 px-1.5 py-0.5 text-green-700">{show(entry.after_values[k])}</span>
        </span>
      ))}
    </span>
  );
}
