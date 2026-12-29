import { useEffect, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertCircle, ArrowLeft, BellOff, Check, CircleDot, Clock, Eye, GitMerge, History, Inbox, Info, MessageSquare,
  MousePointerClick, Send, Sparkles, StickyNote, UserCheck, XCircle,
} from 'lucide-react';
import { api, type ApiError } from '@/api';
import { can, type Permission } from '@/domain/rbac';
import {
  REQUEST_MACHINE, REQUEST_STATUSES, allowedActions, isOpenRequest, type RequestAction, type RequestStatus,
} from '@/domain/stateMachines';
import type {
  AdminRequest, MatchedListing, RequestDetail, RequestEvent, RequestRejectionCode, StaffClosureReason,
} from '@/domain/types';
import { useCurrentUser, usePermissions } from '@/features/auth/sessionStore';
import { useCatalogNames, useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ActionBar, Banner, FitPage, GUTTER, PaneFill, PaneToolbar, Prop, Section, SectionHeader } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { Pager } from '@/components/ui/Pager';
import { Empty, ErrorState, Loading, SkeletonList } from '@/components/ui/States';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { RequestStateBadge } from '@/components/domain/RequestStateBadge';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { fmtDateTime, fmtMoney, fmtNumber, fmtRelative, localName } from '@/lib/format';
import { cn } from '@/lib/cn';

/**
 * FR-ADM-02 requests inbox, on GET/POST /admin/requests (DASHBOARD_API.md §22).
 * Without requests.view_all the API only returns requests assigned to the caller,
 * so every tab is already "mine" for them.
 */
type Scope = 'inbox' | 'mine' | 'all';

/** API permission per action (§22.6–22.11); closing a request is governed by offers.send. */
const ACTION_PERMISSION: Record<RequestAction, Permission> = {
  accept: 'requests.accept', reject: 'requests.reject', merge: 'requests.merge', assign: 'requests.assign',
  send_offers: 'offers.send', close: 'offers.send',
};
const REJECTION_CODES: RequestRejectionCode[] = ['not_serious', 'incomplete_data', 'out_of_coverage', 'duplicate', 'unrealistic_budget', 'other'];
const CLOSURE_REASONS: StaffClosureReason[] = ['found_via_inside', 'found_elsewhere', 'no_longer_searching'];
const MAX_OFFERS = 20;

const parseStatus = (v: string | null): RequestStatus | undefined => (REQUEST_STATUSES as readonly string[]).includes(v ?? '') ? v as RequestStatus : undefined;

export function RequestsPage() {
  const { scope, id } = useParams<{ scope: Scope; id?: string }>();
  const [search] = useSearchParams();
  const { t } = useTranslation();
  const seesAll = can(usePermissions(), 'requests.view_all');
  const scopes: Scope[] = seesAll ? ['inbox', 'mine', 'all'] : ['inbox', 'mine'];
  if (!scope || !scopes.includes(scope)) return <Navigate to="/requests/inbox" replace />;
  const status = scope === 'inbox' ? 'pending_review' : parseStatus(search.get('status'));
  const filters: ListFilters = {
    reference: search.get('ref')?.trim().toUpperCase() || undefined,
    unassigned: search.get('unassigned') === '1' ? true : undefined,
    noResponse: search.get('noreply') === '1' ? true : undefined,
  };

  return (
    <FitPage>
      <PageHeader icon={Inbox} title={t('requests.title')} subtitle={t('requests.subtitle')}
        tabs={<TabLinks items={scopes.map((s) => ({ to: `/requests/${s}`, label: t(`requests.scopes.${s}`) }))} />} />
      <div className="grid min-h-0 flex-1 lg:grid-cols-[minmax(340px,400px)_minmax(0,1fr)] 2xl:grid-cols-[460px_minmax(0,1fr)]">
        <div className={cn('min-h-0 border-line bg-surface lg:overflow-y-auto lg:border-e', id && 'hidden lg:block')}>
          {!seesAll && <Banner tone="sky" icon={<Info />} compact>{t('requests.scopeHint')}</Banner>}
          {/* Keyed so the page number resets when the tab or the status filter changes. */}
          <RequestList key={`${scope}:${status ?? ''}:${filters.reference ?? ''}:${filters.unassigned ?? ''}:${filters.noResponse ?? ''}`}
            scope={scope} status={status} filters={filters} selectedId={id} />
        </div>
        <div className={cn('min-h-0 min-w-0 flex-col lg:flex lg:overflow-y-auto', id ? 'flex' : 'hidden')}>
          {id ? <RequestDetailPane key={id} id={id} scope={scope} /> : (
            <PaneFill><Empty icon={<MousePointerClick />} message={t('requests.select')} /></PaneFill>
          )}
        </div>
      </div>
    </FitPage>
  );
}

/* ------------------------------------------------------------------ Shared formatting */

type CatalogNames = ReturnType<typeof useCatalogNames>;

/** "شقة للبيع — المزة": type, purpose and the most precise place the request names. */
function useRequestTitle(names: CatalogNames) {
  const { t } = useTranslation();
  return (r: AdminRequest) => {
    const purpose = names.item(r.criteria.purpose_id);
    const purposeText = purpose?.code === 'sale' ? t('common.forSale') : purpose?.code === 'rent' ? t('common.forRent') : purpose ? localName(purpose) : '';
    const place = names.name(r.criteria.neighborhood_id) ?? names.name(r.criteria.region_id);
    return [names.name(r.criteria.property_type_id) ?? '—', purposeText].filter(Boolean).join(' ') + (place ? ` — ${place}` : '');
  };
}

/** A request budget. A minimum of "0.0000" means none was given (DASHBOARD_DESIGN_ALIGNMENT.md §7). */
function useBudget() {
  const { t } = useTranslation();
  return ({ min, max, currency }: AdminRequest['criteria']['budget']) => {
    const lo = min === null ? 0 : Number(min);
    const hi = max === null ? null : Number(max);
    if (hi === null) return lo > 0 ? t('requests.budgetFrom', { min: fmtMoney(lo, currency) }) : '—';
    return `${lo > 0 ? fmtMoney(lo, currency) : t('requests.noMinimum')} – ${fmtMoney(hi, currency)}`;
  };
}

/* ------------------------------------------------------------------ List */

type ListFilters = { reference?: string; unassigned?: true; noResponse?: true };

function FilterChip({ active, onClick, children }: { active: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-pressed={active} onClick={onClick}
      className={cn('inline-flex h-7 items-center gap-1 rounded-full border px-2.5 text-xs font-medium transition-colors',
        active ? 'border-brand-600 bg-brand-50 text-brand-700' : 'border-line-strong bg-surface text-ink-600 hover:bg-ink-50')}>
      {children}
    </button>
  );
}

function RequestList({ scope, status, filters, selectedId }: { scope: Scope; status?: RequestStatus; filters: ListFilters; selectedId?: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const location = useLocation();
  const [, setSearch] = useSearchParams();
  const me = useCurrentUser();
  const [page, setPage] = useState(1);
  const [ref, setRef] = useState(filters.reference ?? '');
  /** Changes one query-string filter and keeps the others. */
  const setParam = (key: string, value: string | undefined) => setSearch((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    return next;
  }, { replace: true });
  const q = useQuery({
    queryKey: ['requests', 'list', scope, status ?? 'any', filters, page],
    queryFn: () => api.requests.list({
      status, assignedStaffId: scope === 'mine' ? me?.id : undefined,
      unassigned: scope === 'mine' ? undefined : filters.unassigned,
      reference: filters.reference, noResponse: filters.noResponse, page,
    }),
    placeholderData: keepPreviousData,
  });
  const names = useCatalogNames(q.data?.data.map((r) => r.criteria.region_id));
  const title = useRequestTitle(names);
  const budget = useBudget();

  return (
    <>
      <PaneToolbar>
        {scope === 'inbox' ? <span className="font-medium text-ink-700">{t('requests.scopes.inbox')}</span> : (
          <select aria-label={t('requests.statusFilter')} value={status ?? ''}
            onChange={(e) => setParam('status', e.target.value || undefined)}
            className="h-7 rounded-md border border-line-strong bg-surface px-2 text-xs font-medium text-ink-800 focus:border-brand-600 focus:outline-none">
            <option value="">{t('requests.anyStatus')}</option>
            {REQUEST_STATUSES.map((s) => <option key={s} value={s}>{t(`requests.statuses.${s}`)}</option>)}
          </select>
        )}
        <span className="flex items-center gap-3">
          {q.data && <span className="num">{t('common.total', { n: fmtNumber(q.data.meta.total) })}</span>}
          {q.data && <Pager meta={q.data.meta} onChange={setPage} disabled={q.isFetching} />}
        </span>
      </PaneToolbar>
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-4 py-2">
        <form className="min-w-32 flex-1" onSubmit={(e) => { e.preventDefault(); setParam('ref', ref.trim() || undefined); }}>
          <input type="search" dir="ltr" value={ref} maxLength={32} aria-label={t('requests.referenceFilter')}
            placeholder={t('requests.referenceFilter')}
            onChange={(e) => { setRef(e.target.value); if (!e.target.value) setParam('ref', undefined); }}
            className="h-7 w-full rounded-md border border-line-strong bg-surface px-2 text-xs text-ink-800 placeholder:text-ink-400 focus:border-brand-600 focus:outline-none" />
        </form>
        {scope !== 'mine' && (
          <FilterChip active={!!filters.unassigned} onClick={() => setParam('unassigned', filters.unassigned ? undefined : '1')}>
            {t('requests.onlyUnassigned')}
          </FilterChip>
        )}
        <FilterChip active={!!filters.noResponse} onClick={() => setParam('noreply', filters.noResponse ? undefined : '1')}>
          <BellOff className="size-3" aria-hidden />{t('requests.onlyNoResponse')}
        </FilterChip>
      </div>
      {q.isPending ? <SkeletonList rows={7} /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
        !q.data.data.length ? <Empty icon={<Inbox />} className="min-h-80" /> : (
          <ul className={cn('divide-y divide-line border-b border-line', q.isPlaceholderData && 'opacity-60')}>
            {q.data.data.map((r) => {
              const selected = selectedId === r.id;
              return (
                <li key={r.id}>
                  <button type="button" aria-current={selected} onClick={() => navigate(`/requests/${scope}/${r.id}${location.search}`)}
                    className={cn('relative block w-full py-3.5 text-start transition-colors', GUTTER, selected ? 'bg-brand-50/70' : 'hover:bg-ink-100/50')}>
                    {selected && <span aria-hidden className="absolute inset-y-0 start-0 w-[3px] bg-brand-500" />}
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-medium text-ink-950">{title(r)}</div>
                        <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
                          <bdi className="font-medium text-ink-700">{r.reference}</bdi>
                          <span aria-hidden className="text-ink-300">•</span><PersonName name={r.seeker.display_name} role="seeker" />
                          <span aria-hidden className="text-ink-300">•</span><bdi>{fmtRelative(r.created_at)}</bdi>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-col items-end gap-1">
                        <RequestStateBadge status={r.status} />
                        {r.no_response && <Badge tone="amber"><BellOff className="size-3" aria-hidden />{t('requests.noResponse')}</Badge>}
                      </div>
                    </div>
                    <div className="mt-2.5 flex items-center justify-between gap-3 text-xs">
                      <span className="num font-medium text-ink-800"><bdi>{budget(r.criteria.budget)}</bdi></span>
                      {r.assigned_staff ? (
                        <span className="flex min-w-0 items-center gap-1.5 text-ink-700"><Avatar name={r.assigned_staff.full_name} size="xs" /><span className="truncate">{r.assigned_staff.full_name}</span></span>
                      ) : <span className="text-ink-400">{t('requests.unassigned')}</span>}
                    </div>
                  </button>
                </li>
              );
            })}
          </ul>
        )}
    </>
  );
}

/* ------------------------------------------------------------------ Detail */

type DialogKind = 'reject' | 'close' | 'merge' | 'assign';

function RequestDetailPane({ id, scope }: { id: string; scope: Scope }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['requests', 'detail', id], queryFn: () => api.requests.get(id) });
  const names = useCatalogNames([q.data?.request.criteria.region_id]);
  const staff = useStaffDirectory();
  const title = useRequestTitle(names);
  const budget = useBudget();
  const [dialog, setDialog] = useState<DialogKind | null>(null);

  const done = () => {
    void qc.invalidateQueries({ queryKey: ['requests'] });
    void qc.invalidateQueries({ queryKey: ['audit'] });
    setDialog(null);
  };
  const accept = useMutation({ mutationFn: () => api.requests.accept(id), onSuccess: done });
  const reject = useMutation({ mutationFn: (v: { reasonCode: RequestRejectionCode; note?: string }) => api.requests.reject(id, v), onSuccess: done });
  const close = useMutation({ mutationFn: (v: { reason: StaffClosureReason; note?: string }) => api.requests.close(id, v), onSuccess: done });
  const merge = useMutation({ mutationFn: (targetId: string) => api.requests.merge(id, targetId), onSuccess: done });
  const assign = useMutation({ mutationFn: (staffId: string) => api.requests.assign(id, staffId), onSuccess: done });
  const open = (d: DialogKind) => { [reject, close, merge, assign].forEach((m) => m.reset()); setDialog(d); };

  if (q.isPending) return <PaneFill><Loading /></PaneFill>;
  if (q.isError) return <PaneFill><ErrorState error={q.error} onRetry={() => q.refetch()} /></PaneFill>;
  const { request: r, other_requests: others, merged_requests: mergedIn, offers } = q.data;

  // Buttons = (transitions legal in ST-02) ∩ (permissions this staff member holds).
  const actions = allowedActions(REQUEST_MACHINE, r.status).filter((a) => can(permissions, ACTION_PERMISSION[a]));
  const mergeTargets = others.filter((o) => o.id !== r.id && isOpenRequest(o.status));
  const barActions = actions.filter((a) => a !== 'send_offers' && (a !== 'merge' || mergeTargets.length > 0));
  const staffName = (sid: string | null | undefined) =>
    staff.name(sid) ?? (sid && sid === r.assigned_staff?.id ? r.assigned_staff.full_name : null);
  const c = r.criteria;

  return (
    <div className="flex min-h-full flex-1 animate-fade-in flex-col">
      <div className={cn('border-b border-line py-6', GUTTER)}>
        <Link to={`/requests/${scope}`} className="mb-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-900 lg:hidden">
          <ArrowLeft className="size-3.5 rtl:-scale-x-100" aria-hidden />{t('common.back')}
        </Link>
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <bdi className="num text-xs font-medium text-ink-500">{r.reference}</bdi>
              <RequestStateBadge status={r.status} />
              {r.no_response && <Badge tone="amber"><BellOff className="size-3" aria-hidden />{t('requests.noResponse')}</Badge>}
            </div>
            <h2 className="mt-2 text-xl font-semibold leading-snug tracking-tight text-ink-950">{title(r)}</h2>
          </div>
          <div className="text-end">
            <div className="text-xs text-ink-500">{t('requests.budget')}</div>
            <div className="num mt-0.5 whitespace-nowrap text-xl font-semibold tracking-tight text-ink-950"><bdi>{budget(c.budget)}</bdi></div>
          </div>
        </div>
      </div>

      {r.rejection && (
        <Banner tone="red" icon={<XCircle />}>
          {t('requests.rejectedBanner', { reason: t(`requests.rejectionReasons.${r.rejection.reason_code}`, { defaultValue: r.rejection.reason_code }) })}
          {r.rejection.note && <p className="mt-1 text-ink-700">{r.rejection.note}</p>}
        </Banner>
      )}
      {r.closure && (
        <Banner tone="sky" icon={<Check />}>
          {t('requests.closedBanner', {
            reason: t(`requests.closureReasons.${r.closure.reason}`, { defaultValue: r.closure.reason }),
            by: t(`requests.closedBy.${r.closure.closed_by}`, { defaultValue: r.closure.closed_by }),
          })}
          {r.closure.merged_into_id && (
            <p className="mt-1">
              {t('requests.mergedInto')}{' '}
              <Link to={`/requests/${scope}/${r.closure.merged_into_id}`} className="num font-medium underline underline-offset-2">
                <bdi>{r.closure.merged_into_reference ?? r.closure.merged_into_id.slice(0, 8)}</bdi>
              </Link>
            </p>
          )}
          {r.closure.note && <p className="mt-1 text-ink-700">{r.closure.note}</p>}
        </Banner>
      )}
      {r.no_response && isOpenRequest(r.status) && (
        <Banner tone="amber" icon={<BellOff />}>{t('requests.noResponseBanner', { date: fmtDateTime(r.no_response_flagged_at ?? r.last_activity_at) })}</Banner>
      )}
      {accept.isError && (
        <Banner tone="red" icon={<AlertCircle />}><span role="alert">{(accept.error as ApiError).message}</span></Banner>
      )}

      <Section>
        <SectionHeader title={t('requests.details')} />
        <dl className={cn('grid pb-1 sm:grid-cols-2 sm:gap-x-10', GUTTER)}>
          <Prop label={t('requests.seeker')}>
            <span className="inline-flex items-center gap-2 font-medium">
              <Avatar name={r.seeker.display_name} size="xs" />
              <PersonName name={r.seeker.display_name} role="seeker" phoneMasked={r.seeker.phone_masked} />
            </span>
          </Prop>
          <Prop label={t('requests.phone')}>
            <MaskedPhone masked={r.seeker.phone_masked} onReveal={(purpose) => api.requests.revealSeekerPhone(r.id, purpose)} />
          </Prop>
          <Prop label={t('requests.assignee')}>
            {r.assigned_staff
              ? <span className="inline-flex items-center gap-2"><Avatar name={r.assigned_staff.full_name} size="xs" />{r.assigned_staff.full_name ?? t('requests.actors.staff')}</span>
              : <span className="text-ink-400">{t('requests.unassigned')}</span>}
          </Prop>
          <Prop label={r.first_offer_latency_seconds !== null ? t('requests.firstOffer') : t('requests.waitingFor')}>
            <span className="num inline-flex items-center gap-1.5"><Clock className="size-3.5 text-ink-400" aria-hidden />
              {r.first_offer_latency_seconds !== null
                ? `${fmtNumber(Math.round(r.first_offer_latency_seconds / 3600))} ${t('kpis.hours')}`
                : fmtRelative(r.accepted_at ?? r.created_at)}
            </span>
          </Prop>
          <Prop label={t('requests.createdAt')}><span className="num">{fmtDateTime(r.created_at)}</span></Prop>
          {r.accepted_at && <Prop label={t('requests.acceptedAt')}><span className="num">{fmtDateTime(r.accepted_at)}</span></Prop>}
          {c.rooms !== null && <Prop label={t('requests.rooms')}><span className="num font-medium">{fmtNumber(c.rooms)}</span></Prop>}
          {c.area_sqm !== null && <Prop label={t('requests.area')}><span className="num">{t('requests.sqm', { n: fmtNumber(c.area_sqm) })}</span></Prop>}
          {c.floor !== null && <Prop label={t('requests.floor')}><span className="num">{fmtNumber(c.floor)}</span></Prop>}
          {c.finishing && <Prop label={t('requests.finishingLabel')}>{t(`requests.finishing.${c.finishing}`, { defaultValue: c.finishing })}</Prop>}
          {c.furnishing && <Prop label={t('requests.furnishing')}>{t(`review.furnishing.${c.furnishing}`, { defaultValue: c.furnishing })}</Prop>}
          {c.legal_status && <Prop label={t('requests.legalStatus')}><bdi>{c.legal_status}</bdi></Prop>}
          {c.rent_duration_months !== null && <Prop label={t('requests.rentDuration')}><span className="num">{t('requests.months', { n: fmtNumber(c.rent_duration_months) })}</span></Prop>}
        </dl>
        {c.description && (
          <div className={cn('pb-5', GUTTER)}>
            <div className="border-t border-line pt-3.5">
              <div className="text-[13px] text-ink-500">{t('requests.description')}</div>
              <p className="mt-1 whitespace-pre-line text-[13.5px] leading-relaxed text-ink-800">{c.description}</p>
            </div>
          </div>
        )}
      </Section>

      {(others.length > 0 || mergedIn.length > 0) && (
        <Section>
          {others.length > 0 && (
            <RelatedList title={t('requests.otherRequests')} items={others.map((o) => ({
              id: o.id, reference: o.reference, aside: <><span className="num text-xs text-ink-500">{fmtRelative(o.created_at)}</span><RequestStateBadge status={o.status} /></>,
            }))} scope={scope} />
          )}
          {mergedIn.length > 0 && (
            <RelatedList title={t('requests.mergedRequests')} icon={<GitMerge />} items={mergedIn.map((m) => ({
              id: m.id, reference: m.reference, aside: m.merged_at ? <span className="num text-xs text-ink-500">{fmtDateTime(m.merged_at)}</span> : null,
            }))} scope={scope} />
          )}
        </Section>
      )}

      {actions.includes('send_offers') && <MatchesPanel requestId={r.id} />}
      {offers.length > 0 && <OffersSent offers={offers} staffName={staffName} />}

      <Timeline detail={q.data} staffName={staffName} />

      {barActions.length > 0 && (
        <ActionBar>
          {barActions.map((a) => (
            <Button key={a} variant={a === 'accept' ? 'primary' : a === 'reject' || a === 'close' ? 'danger' : 'secondary'}
              loading={a === 'accept' && accept.isPending}
              onClick={() => (a === 'accept' ? accept.mutate() : open(a as DialogKind))}>
              {a === 'accept' && <Check />}{a === 'assign' && <UserCheck />}{a === 'merge' && <GitMerge />}
              {t(`requests.actions.${a}`)}
            </Button>
          ))}
        </ActionBar>
      )}

      <ReasonDialog
        open={dialog === 'reject'} title={t('requests.rejectTitle')} hint={t('requests.rejectHint')}
        reasons={REJECTION_CODES.map((code) => ({ value: code, label: t(`requests.rejectionReasons.${code}`) }))}
        noteLabel={t('requests.rejectNote')} noteHint={t('requests.rejectNoteHint')}
        confirmLabel={t('requests.actions.reject')} danger loading={reject.isPending} error={reject.error}
        onClose={() => setDialog(null)} onConfirm={({ reason, note }) => reject.mutate({ reasonCode: reason as RequestRejectionCode, note })}
      />
      <ReasonDialog
        open={dialog === 'close'} title={t('requests.closeTitle')} hint={t('requests.closeHint')}
        reasons={CLOSURE_REASONS.map((code) => ({ value: code, label: t(`requests.closureReasons.${code}`) }))}
        noteLabel={t('requests.closeNote')}
        confirmLabel={t('requests.actions.close')} danger loading={close.isPending} error={close.error}
        onClose={() => setDialog(null)} onConfirm={({ reason, note }) => close.mutate({ reason: reason as StaffClosureReason, note })}
      />
      <MergeDialog open={dialog === 'merge'} targets={mergeTargets} loading={merge.isPending} error={merge.error}
        onClose={() => setDialog(null)} onConfirm={(targetId) => merge.mutate(targetId)} />
      <AssignDialog open={dialog === 'assign'} currentId={r.assigned_staff?.id ?? null} loading={assign.isPending} error={assign.error}
        onClose={() => setDialog(null)} onConfirm={(staffId) => assign.mutate(staffId)} />
    </div>
  );
}

function RelatedList({ title, icon, items, scope }: { title: string; icon?: ReactNode; items: { id: string; reference: string; aside: ReactNode }[]; scope: Scope }) {
  return (
    <>
      <SectionHeader icon={icon ?? <History />} title={title} />
      <ul className="divide-y divide-line border-t border-line">
        {items.map((it) => (
          <li key={it.id}>
            <Link to={`/requests/${scope}/${it.id}`} className={cn('flex items-center justify-between gap-3 py-2.5 transition-colors hover:bg-ink-100/40', GUTTER)}>
              <bdi className="num text-[13px] font-medium text-ink-900">{it.reference}</bdi>
              <span className="flex items-center gap-2">{it.aside}</span>
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}

/* ------------------------------------------------------------------ Listings: matches and offers */

/** One listing card line, with the catalog names and rent period the API embeds (§7). */
function ListingLine({ listing, children }: { listing: MatchedListing; children?: ReactNode }) {
  const { t, i18n } = useTranslation();
  const place = listing.neighborhood ?? listing.region;
  const title = i18n.language === 'en' ? listing.title_en || listing.title : listing.title;
  return (
    <div className="flex min-w-0 flex-1 items-center gap-3.5">
      <div className="min-w-0 flex-1">
        <div className="truncate text-[13.5px] font-medium text-ink-950"><bdi>{title}</bdi></div>
        <div className="num mt-0.5 flex flex-wrap items-center gap-x-2 text-xs text-ink-500">
          <bdi className="font-medium text-ink-700">{listing.reference}</bdi>
          {listing.attributes.area_sqm !== null && <><span aria-hidden className="text-ink-300">•</span><bdi>{t('requests.sqm', { n: fmtNumber(listing.attributes.area_sqm) })}</bdi></>}
          {listing.attributes.rooms !== null && <><span aria-hidden className="text-ink-300">•</span><bdi>{fmtNumber(listing.attributes.rooms)} {t('requests.rooms')}</bdi></>}
          {place && <><span aria-hidden className="text-ink-300">•</span><bdi>{localName(place)}</bdi></>}
        </div>
        {children}
      </div>
      <div className="num shrink-0 text-end text-[13.5px] font-semibold text-ink-950">
        <bdi>{fmtMoney(Number(listing.price.amount), listing.price.currency)}</bdi>
        {listing.price.period === 'monthly' && <span className="ms-1 text-xs font-normal text-ink-500">{t('requests.perMonth')}</span>}
      </div>
    </div>
  );
}

function MatchesPanel({ requestId }: { requestId: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['requests', 'matches', requestId, page],
    queryFn: () => api.requests.matches(requestId, page),
    placeholderData: keepPreviousData,
  });
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [note, setNote] = useState('');
  const send = useMutation({
    mutationFn: () => api.requests.sendOffers(requestId, { listingIds: [...picked], note: note.trim() || undefined }),
    onSuccess: () => {
      setPicked(new Set());
      setNote('');
      void qc.invalidateQueries({ queryKey: ['requests'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });
  const toggle = (id: string) => setPicked((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else if (n.size < MAX_OFFERS) n.add(id); return n; });
  const rows = q.data?.data.filter((m): m is typeof m & { listing: MatchedListing } => m.listing !== null) ?? [];
  const err = send.error as ApiError | null;

  return (
    <Section>
      <SectionHeader icon={<Sparkles />} title={t('requests.matches')} description={t('requests.matchesHint')}
        aside={q.data && <span className="flex items-center gap-2"><Badge>{fmtNumber(q.data.meta.total)}</Badge><Pager meta={q.data.meta} onChange={setPage} disabled={q.isFetching} /></span>} />
      {q.isPending ? <SkeletonList rows={3} className="border-t border-line" /> : q.isError ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> :
        !rows.length ? <Empty icon={<Sparkles />} message={t('requests.noMatches')} className="border-t border-line py-10" /> : (
          <>
            <ul className={cn('divide-y divide-line border-t border-line', q.isPlaceholderData && 'opacity-60')}>
              {rows.map((m) => {
                const on = picked.has(m.listing.id);
                const locked = m.already_offered || (!on && picked.size >= MAX_OFFERS);
                return (
                  <li key={m.id}>
                    <label className={cn('flex items-center gap-3.5 py-3 transition-colors', GUTTER,
                      m.already_offered ? 'cursor-default opacity-70' : 'cursor-pointer', on ? 'bg-brand-50/70' : !locked && 'hover:bg-ink-100/40')}>
                      <input type="checkbox" className="size-4 shrink-0 rounded accent-brand-600" checked={on || m.already_offered} disabled={locked} onChange={() => toggle(m.listing.id)} />
                      <ListingLine listing={m.listing}>
                        <div className="mt-1 flex items-center gap-2">
                          <span className="h-1 w-12 overflow-hidden rounded-full bg-ink-100"><span className="block h-full rounded-full bg-brand-600" style={{ width: `${Math.max(0, Math.min(100, m.score))}%` }} /></span>
                          <span className="num text-[11px] font-medium text-brand-700">{t('requests.score')} {fmtNumber(m.score)}%</span>
                          {m.already_offered && <Badge tone="neutral">{t('requests.alreadyOffered')}</Badge>}
                        </div>
                      </ListingLine>
                    </label>
                  </li>
                );
              })}
            </ul>
            <div className={cn('space-y-2 border-t border-line bg-paper/60 py-3', GUTTER)}>
              <div className="flex flex-col gap-2 sm:flex-row">
                <input className={cn(inputClass, 'h-9 py-0')} maxLength={1000} placeholder={t('requests.offerNote')} title={t('requests.offerNoteHint')}
                  aria-label={t('requests.offerNote')} value={note} onChange={(e) => setNote(e.target.value)} />
                <Button variant="primary" className="whitespace-nowrap" disabled={!picked.size} loading={send.isPending} onClick={() => send.mutate()}>
                  <Send className="rtl:-scale-x-100" />{t('requests.sendSelected')}
                  {picked.size > 0 && <span className="num rounded-full bg-white/20 px-1.5 text-[11px]">{picked.size}</span>}
                </Button>
              </div>
              <p className="text-xs text-ink-500">{t('requests.offerNoteHint')} · {t('requests.maxOffers')}</p>
              {err && <p role="alert" className="text-xs text-red-700">{err.field('listing_ids') ?? err.field('note') ?? err.message}</p>}
            </div>
          </>
        )}
    </Section>
  );
}

function OffersSent({ offers, staffName }: { offers: RequestDetail['offers']; staffName: (id: string | null | undefined) => string | null }) {
  const { t } = useTranslation();
  return (
    <Section>
      <SectionHeader icon={<Send className="rtl:-scale-x-100" />} title={t('requests.offers')} aside={<Badge>{fmtNumber(offers.length)}</Badge>} />
      <ul className="divide-y divide-line border-t border-line">
        {offers.map((o) => {
          const sender = staffName(o.sent_by) ?? o.sender?.first_name;
          const meta = (
            <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-ink-500">
              <OfferResponseBadge offer={o} />
              {o.response_reason && <bdi className="text-ink-700">“{o.response_reason}”</bdi>}
              <span className="num">{fmtRelative(o.sent_at)}</span>
              {sender && <span>{t('requests.sentBy', { name: sender })}</span>}
            </div>
          );
          return (
            <li key={o.id} className={cn('py-3', GUTTER)}>
              {o.listing ? <ListingLine listing={o.listing}>{meta}</ListingLine> : (
                <div className="text-[13.5px] text-ink-500">{t('requests.offerUnavailable')}{meta}</div>
              )}
            </li>
          );
        })}
      </ul>
    </Section>
  );
}

function OfferResponseBadge({ offer }: { offer: RequestDetail['offers'][number] }) {
  const { t } = useTranslation();
  if (!offer.response) return <Badge tone="neutral">{t('requests.responses.pending')}</Badge>;
  const reason = offer.response_reason_code ? ` · ${t(`requests.declineReasons.${offer.response_reason_code}`, { defaultValue: offer.response_reason_code })}` : '';
  return <Badge tone={offer.response === 'want_viewing' ? 'green' : 'red'}>{t(`requests.responses.${offer.response}`)}{reason}</Badge>;
}

/* ------------------------------------------------------------------ Timeline + notes */

function Timeline({ detail, staffName }: { detail: RequestDetail; staffName: (id: string | null | undefined) => string | null }) {
  const { t, i18n } = useTranslation();
  const qc = useQueryClient();
  const r = detail.request;
  const [note, setNote] = useState('');
  const add = useMutation({
    mutationFn: () => api.requests.addNote(r.id, note.trim()),
    onSuccess: () => {
      setNote('');
      void qc.invalidateQueries({ queryKey: ['requests', 'detail', r.id] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
    },
  });

  const text = (e: RequestEvent) => {
    const key = `requests.events.${e.event_type}`;
    if (!i18n.exists(key)) return e.event_type;
    const p = e.payload;
    const str = (v: unknown) => (typeof v === 'string' ? v : '');
    const decline = str(p.reason_code) ? ` · ${t(`requests.declineReasons.${str(p.reason_code)}`, { defaultValue: str(p.reason_code) })}` : '';
    return t(key, {
      reason: e.event_type === 'request.closed'
        ? t(`requests.closureReasons.${str(p.reason)}`, { defaultValue: str(p.reason) })
        : t(`requests.rejectionReasons.${str(p.reason_code)}`, { defaultValue: str(p.reason_code) }),
      name: staffName(str(p.assignee_id)) ?? t('requests.actors.staff'),
      reference: str(p.target_reference) || str(p.source_reference),
      count: Array.isArray(p.listing_ids) ? fmtNumber(p.listing_ids.length) : '',
      response: (str(p.response) ? t(`requests.responses.${str(p.response)}`, { defaultValue: str(p.response) }) : '') + decline,
    });
  };
  /** Free text the event carries: a note body, the offer note, a rejection note or the seeker's reason. */
  const body = (e: RequestEvent) => {
    const p = e.payload;
    const v = e.event_type === 'note.added' ? p.body : e.event_type === 'offer.responded' ? p.reason : p.note;
    return typeof v === 'string' && v.trim() ? v : null;
  };
  const actor = (e: RequestEvent) => e.actor_type === 'seeker'
    ? (r.seeker.display_name?.trim() || t('people.unnamed.seeker'))
    : e.actor_type === 'system' ? t('requests.actors.system') : staffName(e.actor_id) ?? t('requests.actors.staff');

  return (
    <section className="flex-1">
      <SectionHeader icon={<History />} title={t('requests.timeline')} />
      <div className={cn('pb-2', GUTTER)}>
        <div className="flex flex-col gap-2 sm:flex-row sm:items-start">
          <textarea className={cn(inputClass, 'min-h-[38px] resize-y py-2')} rows={1} maxLength={2000} placeholder={t('requests.notePlaceholder')}
            aria-label={t('requests.addNote')} value={note} onChange={(e) => setNote(e.target.value)} />
          <Button className="whitespace-nowrap" disabled={!note.trim()} loading={add.isPending} onClick={() => add.mutate()}><StickyNote />{t('requests.addNote')}</Button>
        </div>
        {add.isError && <p role="alert" className="mt-1.5 text-xs text-red-700">{(add.error as ApiError).field('body') ?? (add.error as ApiError).message}</p>}
      </div>
      <ol className={cn('pb-8 pt-4', GUTTER)}>
        {[...detail.timeline].reverse().map((e, i, all) => {
          const kind = e.event_type === 'note.added' ? 'note' : e.event_type.startsWith('offer.') ? (e.actor_type === 'seeker' ? 'reply' : 'offer')
            : e.event_type === 'seeker_phone.revealed' ? 'access' : 'state';
          const Icon = { state: CircleDot, offer: Send, reply: MessageSquare, note: StickyNote, access: Eye }[kind];
          const tone = {
            state: 'bg-ink-100 text-ink-700', offer: 'bg-brand-50 text-brand-700', reply: 'bg-sky-100/70 text-sky-700',
            note: 'bg-amber-100/70 text-amber-700', access: 'bg-ink-100 text-ink-500',
          }[kind];
          const extra = body(e);
          return (
            <li key={e.id} className="relative flex gap-3.5 pb-5 last:pb-0">
              {i < all.length - 1 && <span aria-hidden className="absolute start-[13.5px] top-8 bottom-1 w-px bg-line" />}
              <span className={cn('relative grid size-7 shrink-0 place-items-center rounded-full ring-4 ring-surface', tone)}><Icon className={cn('size-3.5', kind === 'offer' && 'rtl:-scale-x-100')} /></span>
              <div className="min-w-0 pt-0.5">
                <p className="flex flex-wrap items-center gap-2 text-[13.5px] text-ink-950">
                  <span>{text(e)}</span>
                  {!e.visible_to_seeker && <Badge tone="neutral">{t('requests.internal')}</Badge>}
                </p>
                {extra && <p className="mt-1 whitespace-pre-line text-[13px] leading-relaxed text-ink-700">{extra}</p>}
                <p className="num mt-0.5 text-xs text-ink-500"><bdi>{actor(e)}</bdi> · {fmtDateTime(e.occurred_at)}</p>
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/* ------------------------------------------------------------------ Dialogs */

function MergeDialog({ open, targets, loading, error, onClose, onConfirm }: {
  open: boolean; targets: RequestDetail['other_requests']; loading: boolean; error: unknown; onClose: () => void; onConfirm: (id: string) => void;
}) {
  const { t } = useTranslation();
  const [target, setTarget] = useState('');
  const only = targets.length === 1 ? targets[0]!.id : '';
  useEffect(() => { if (open) setTarget(only); }, [open, only]);
  const err = error as ApiError | null;
  return (
    <Dialog open={open} onClose={onClose} title={t('requests.mergeTitle')} description={t('requests.mergeHint')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} disabled={!target} onClick={() => onConfirm(target)}><GitMerge />{t('requests.actions.merge')}</Button>
      </>
    }>
      <Field label={t('requests.mergeInto')} error={err?.field('target_request_id') ?? err?.message}>
        <select className={inputClass} value={target} onChange={(e) => setTarget(e.target.value)}>
          <option value="" disabled>—</option>
          {targets.map((o) => <option key={o.id} value={o.id}>{o.reference} · {t(`requests.statuses.${o.status}`)}</option>)}
        </select>
      </Field>
    </Dialog>
  );
}

function AssignDialog({ open, currentId, loading, error, onClose, onConfirm }: {
  open: boolean; currentId: string | null; loading: boolean; error: unknown; onClose: () => void; onConfirm: (id: string) => void;
}) {
  const { t } = useTranslation();
  const me = useCurrentUser()!;
  const staff = useStaffDirectory();
  // The API accepts active members holding requests.view or requests.view_all (§22.9).
  const eligible = staff.members?.filter((m) => m.status === 'active' && (m.permissions.includes('requests.view') || m.permissions.includes('requests.view_all')));
  const options = eligible ?? [{ id: me.id, full_name: me.full_name }];
  const [assignee, setAssignee] = useState('');
  useEffect(() => { if (open) setAssignee(currentId === me.id ? '' : me.id); }, [open, currentId, me.id]);
  const err = error as ApiError | null;

  return (
    <Dialog open={open} onClose={onClose} title={t('requests.assignTitle')} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
        <Button size="sm" variant="primary" loading={loading} disabled={!assignee || assignee === currentId} onClick={() => onConfirm(assignee)}><UserCheck />{t('common.confirm')}</Button>
      </>
    }>
      <div className="space-y-3">
        <Field label={t('requests.assignTo')} hint={staff.allowed ? t('requests.assignHint') : t('requests.assignSelfOnly')} error={err?.field('staff_id') ?? err?.message}>
          <select className={inputClass} value={assignee} onChange={(e) => setAssignee(e.target.value)}>
            <option value="" disabled>—</option>
            {options.map((m) => (
              <option key={m.id} value={m.id} disabled={m.id === currentId}>
                {m.id === currentId ? t('requests.current', { name: m.full_name }) : m.id === me.id ? t('requests.me', { name: m.full_name }) : m.full_name}
              </option>
            ))}
          </select>
        </Field>
      </div>
    </Dialog>
  );
}
