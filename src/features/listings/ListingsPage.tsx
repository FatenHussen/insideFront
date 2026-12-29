import { useEffect, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  Archive, ArrowLeft, ArrowRightLeft, Building2, CheckCircle2, ClipboardList, Eye, EyeOff, FileClock, History, Home, Images, Lock, PhoneCall, User,
} from 'lucide-react';
import { api } from '@/api';
import type { ContactOutcome, ContactTask, ListingRevision, ListingSettings as ListingSettingsValues, StaffListing } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { Segmented, TabLinks } from '@/components/ui/Tabs';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, Select, TextArea, TextInput, errorFor } from '@/components/ui/Form';
import { ErrorState, Loading } from '@/components/ui/States';
import { Banner, GUTTER, Prop, SectionHeader } from '@/components/ui/Section';
import { ProtectedImage } from '@/components/domain/ProtectedImage';
import { fmtAmount, fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

/** §21 listings administration: /listings, /listings/:id, /listings/tasks, /listings/settings. */
export function ListingsPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'tasks') return <ContactTasks />;
  if (splat === 'settings') return <ListingSettings />;
  if (splat) return <ListingDetail key={splat} id={splat} />;
  return <ListingIndex />;
}

function ListingTabs() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return (
    <TabLinks items={[
      { to: '/listings', label: t('moderation.tabs.list'), end: true },
      ...(can(permissions, 'listings.follow_up') ? [{ to: '/listings/tasks', label: t('moderation.tabs.tasks') }] : []),
      ...(can(permissions, 'listings.view') ? [{ to: '/listings/settings', label: t('moderation.tabs.settings') }] : []),
    ]} />
  );
}

const STATUSES = ['draft', 'pending_review', 'published', 'rejected', 'changes_requested'] as const;
const STATUS_TONE: Record<string, Tone> = { draft: 'neutral', pending_review: 'amber', published: 'green', rejected: 'red', changes_requested: 'sky' };

function StatusBadge({ status }: { status: string }) {
  const { t } = useTranslation();
  return <Badge tone={STATUS_TONE[status] ?? 'neutral'}>{t(`moderation.status.${status}`, { defaultValue: status })}</Badge>;
}

/** Public, archived, or hidden with every reason that keeps it hidden. */
function Visibility({ listing, compact }: { listing: Pick<StaffListing, 'is_public' | 'archived_at' | 'hidden_reasons'>; compact?: boolean }) {
  const { t } = useTranslation();
  if (listing.archived_at) return <Badge tone="neutral" dot>{t('moderation.vis.archived')}</Badge>;
  if (listing.is_public) return <Badge tone="green" dot>{t('moderation.vis.public')}</Badge>;
  if (listing.hidden_reasons.length === 0) return <Badge tone="amber" dot>{t('moderation.vis.hidden')}</Badge>;
  const reasons = compact ? listing.hidden_reasons.slice(0, 2) : listing.hidden_reasons;
  return (
    <span className="inline-flex flex-wrap gap-1">
      {reasons.map((r) => <Badge key={r} tone={r === 'moderation' ? 'red' : 'amber'} dot>{t(`moderation.hiddenReasons.${r}`, { defaultValue: r })}</Badge>)}
      {compact && listing.hidden_reasons.length > 2 && <Badge>+{listing.hidden_reasons.length - 2}</Badge>}
    </span>
  );
}

/* ---------------------------------------------------------------- Index (§21.1) */

function ListingIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);
  const [search, setSearch] = useState('');
  const [reference, setReference] = useState('');
  const [status, setStatus] = useState('');
  const [publisher, setPublisher] = useState('');
  const [visibility, setVisibility] = useState('');
  const term = search.trim().slice(0, 100);
  const q = useQuery({
    queryKey: ['listings', { page, perPage, term, reference, status, publisher, visibility }],
    queryFn: () => api.moderation.listings({
      page, per_page: perPage,
      search: term.length >= 2 ? term : undefined,
      reference: reference.trim() || undefined,
      status: status || undefined,
      publisher_type: publisher || undefined,
      visibility: visibility || undefined,
    }),
    placeholderData: keepPreviousData,
  });
  const reset = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  return (
    <>
      <PageHeader icon={Home} title={t('nav.listings')} subtitle={t('moderation.subtitle')} tabs={<ListingTabs />} />
      <FilterBar>
        <SearchInput value={search} onChange={reset(setSearch)} placeholder={t('moderation.search')} />
        <SearchInput value={reference} onChange={reset(setReference)} placeholder={t('moderation.reference')} className="sm:w-56" />
        <FilterSelect label={t('ui.status')} value={status} onChange={reset(setStatus)}
          options={STATUSES.map((s) => ({ value: s, label: t(`moderation.status.${s}`) }))} />
        <FilterSelect label={t('moderation.publisher')} value={publisher} onChange={reset(setPublisher)}
          options={(['owner', 'office'] as const).map((s) => ({ value: s, label: t(`moderation.publisherTypes.${s}`) }))} />
        <FilterSelect label={t('moderation.visibility')} value={visibility} onChange={reset(setVisibility)}
          options={(['public', 'hidden', 'archived'] as const).map((s) => ({ value: s, label: t(`moderation.vis.${s}`) }))} />
        <select aria-label={t('moderation.perPage')} className="h-9 rounded-lg border border-line-strong bg-surface px-3 text-[13px]"
          value={perPage} onChange={(e) => { setPerPage(Number(e.target.value)); setPage(1); }}>
          {[25, 50, 100].map((n) => <option key={n} value={n}>{n}</option>)}
        </select>
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/listings/${r.id}`)}
        empty={t('ui.noResults')} emptyHint={t('ui.noResultsHint')} emptyIcon={<Home />}
        columns={[
          { key: 'ref', header: t('moderation.cols.reference'), cell: (r) => <bdi className="num font-medium text-ink-950">{r.reference}</bdi> },
          { key: 'title', header: t('moderation.cols.title'), cell: (r) => <span className="line-clamp-1 max-w-xs">{r.title ?? '—'}</span> },
          { key: 'price', header: t('moderation.cols.price'), className: 'hidden md:table-cell', cell: (r) => <span className="num">{r.price ? fmtAmount(r.price.amount, r.price.currency) : '—'}</span> },
          {
            key: 'publisher', header: t('moderation.publisher'), className: 'hidden lg:table-cell', cell: (r) => (
              <span className="inline-flex items-center gap-1.5 text-ink-700">
                {r.publisher_type === 'office' ? <Building2 className="size-3.5 text-ink-400" aria-hidden /> : <User className="size-3.5 text-ink-400" aria-hidden />}
                {t(`moderation.publisherTypes.${r.publisher_type}`)}
              </span>
            ),
          },
          { key: 'status', header: t('ui.status'), cell: (r) => <StatusBadge status={r.status} /> },
          { key: 'vis', header: t('moderation.visibility'), cell: (r) => <Visibility listing={r} compact /> },
          { key: 'updated', header: t('moderation.cols.updated'), className: 'hidden xl:table-cell', cell: (r) => <span className="num text-xs text-ink-500">{fmtDateTime(r.updated_at)}</span> },
        ]} />
    </>
  );
}

/* ---------------------------------------------------------------- Detail (§21.2–21.6) */

function ListingDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const q = useQuery({ queryKey: ['listings', id], queryFn: () => api.moderation.listing(id) });
  const [action, setAction] = useState<'hide' | 'unhide' | null>(null);
  const [transfer, setTransfer] = useState(false);
  const [flash, setFlash] = useState<string | null>(null);
  const mut = useMutation({
    mutationFn: (reason: string) => action === 'hide' ? api.moderation.hide(id, reason) : api.moderation.unhide(id, reason),
    onSuccess: (listing) => {
      setAction(null);
      qc.setQueryData(['listings', id], (old: StaffListing | undefined) => ({ ...old, ...listing, revisions: listing.revisions ?? old?.revisions }));
      void qc.invalidateQueries({ queryKey: ['listings'] });
    },
  });

  const header = (title: string, subtitle?: string, actions?: ReactNode) => (
    <PageHeader icon={Home} title={title} subtitle={subtitle} actions={actions} tabs={<ListingTabs />}
      meta={<Link to="/listings" className="inline-flex items-center gap-1.5 text-[13px] font-medium text-ink-500 hover:text-ink-950">
        <ArrowLeft className="size-4 rtl:-scale-x-100" aria-hidden />{t('moderation.back')}
      </Link>} />
  );
  if (q.isPending) return <>{header(t('nav.listings'))}<Loading /></>;
  if (q.isError) return <>{header(t('nav.listings'))}<ErrorState error={q.error} onRetry={() => q.refetch()} /></>;

  const l = q.data;
  const canManage = can(permissions, 'listings.manage');
  const moderated = l.hidden_reasons.includes('moderation');
  const actions = canManage && (
    <>
      {l.publisher_type === 'owner' && l.owner_user_id && (
        <Button size="sm" variant="secondary" onClick={() => setTransfer(true)}><ArrowRightLeft />{t('moderation.transfer.action')}</Button>
      )}
      {moderated
        ? <Button size="sm" variant="secondary" onClick={() => { mut.reset(); setAction('unhide'); }}><Eye />{t('moderation.unhide')}</Button>
        : <Button size="sm" variant="danger" onClick={() => { mut.reset(); setAction('hide'); }}><EyeOff />{t('moderation.hide')}</Button>}
    </>
  );

  return (
    <>
      {header(l.reference, l.title ?? undefined, actions)}
      {flash && <Banner tone="green" compact icon={<CheckCircle2 />}>{flash}</Banner>}
      {l.archived_at && (
        <Banner tone="sky" icon={<Archive />}>
          {t('moderation.vis.archived')} · <span className="num">{fmtDateTime(l.archived_at)}</span>
          {l.archive_reason && <> — {t(`moderation.archiveReasons.${l.archive_reason}`, { defaultValue: l.archive_reason })}</>}
        </Banner>
      )}
      {l.pending_revision_id && <Banner tone="amber" icon={<FileClock />}>{t('moderation.detail.pendingRevision')}</Banner>}

      <div className="grid gap-px bg-line lg:grid-cols-[minmax(0,1fr)_minmax(300px,400px)] [&>*]:bg-surface">
        <section className="min-w-0">
          <SectionHeader icon={<ClipboardList />} title={t('moderation.detail.overview')} />
          <dl className={cn('pb-4', GUTTER)}>
            <Prop label={t('ui.status')}><StatusBadge status={l.status} /></Prop>
            <Prop label={t('moderation.detail.publicNow')}>
              <Badge tone={l.is_public ? 'green' : 'amber'} dot>{l.is_public ? t('moderation.detail.yes') : t('moderation.detail.no')}</Badge>
            </Prop>
            <Prop label={t('moderation.detail.hiddenBy')}>
              {l.hidden_reasons.length === 0 ? <span className="text-ink-400">{t('moderation.detail.notHidden')}</span> : <Visibility listing={{ ...l, is_public: false, archived_at: null }} />}
            </Prop>
            <Prop label={t('moderation.cols.price')}><span className="num">{l.price ? fmtAmount(l.price.amount, l.price.currency) : '—'}</span></Prop>
            <Prop label={t('moderation.publisher')}>{t(`moderation.publisherTypes.${l.publisher_type}`)}</Prop>
            <Prop label={t('moderation.detail.publishedAt')}><span className="num">{l.published_at ? fmtDateTime(l.published_at) : '—'}</span></Prop>
            <Prop label={t('moderation.detail.availabilityDue')}><span className="num">{l.availability_due_at ? fmtDateTime(l.availability_due_at) : '—'}</span></Prop>
            <Prop label={t('moderation.detail.featuredUntil')}><span className="num">{l.featured_until ? fmtDateTime(l.featured_until) : '—'}</span></Prop>
            {l.archived_at && (
              <>
                <Prop label={t('moderation.detail.archivedAt')}><span className="num">{fmtDateTime(l.archived_at)}</span></Prop>
                <Prop label={t('moderation.detail.archiveReason')}>{l.archive_reason ? t(`moderation.archiveReasons.${l.archive_reason}`, { defaultValue: l.archive_reason }) : '—'}</Prop>
              </>
            )}
            <Prop label={t('ui.updatedAt')}><span className="num">{fmtDateTime(l.updated_at)}</span></Prop>
          </dl>
        </section>

        <aside className="min-w-0">
          <SectionHeader icon={<User />} title={t('moderation.detail.owner')} />
          <dl className={cn('pb-4', GUTTER)}>
            <Prop label={t('moderation.detail.owner')}>
              {l.owner_user_id ? (
                can(permissions, 'customers.view')
                  ? <Link to={`/team/customers/${l.owner_user_id}`} className="font-medium text-brand-700 hover:underline">{t('moderation.detail.openOwner')}</Link>
                  : <bdi className="num text-xs">{l.owner_user_id}</bdi>
              ) : '—'}
            </Prop>
            <Prop label={t('moderation.detail.office')}>
              {l.organization_id ? (
                can(permissions, 'organizations.view')
                  ? <Link to={`/offices/organizations/${l.organization_id}`} className="font-medium text-brand-700 hover:underline">{t('moderation.detail.openOffice')}</Link>
                  : <bdi className="num text-xs">{l.organization_id}</bdi>
              ) : '—'}
            </Prop>
          </dl>
          <details className={cn('border-t border-line py-3 text-xs text-ink-500', GUTTER)}>
            <summary className="cursor-pointer font-medium text-ink-700">{t('moderation.detail.ids')}</summary>
            <dl className="mt-2 space-y-1">
              {([['id', l.id], ['property_type_id', l.property_type_id], ['purpose_id', l.purpose_id], ['region_id', l.region_id],
                ['neighborhood_id', l.neighborhood_id], ['pending_revision_id', l.pending_revision_id]] as const).map(([k, v]) => (
                <div key={k} className="flex justify-between gap-3"><dt>{k}</dt><dd><bdi className="num break-all">{v ?? '—'}</bdi></dd></div>
              ))}
            </dl>
          </details>
        </aside>
      </div>

      <Revisions listing={l} />

      <ConfirmDialog open={!!action} onClose={() => setAction(null)}
        title={action === 'hide' ? t('moderation.hide') : t('moderation.unhide')}
        description={action === 'hide' ? t('moderation.hideHint') : t('moderation.unhideHint')}
        reason="required" minLength={3} danger={action === 'hide'} confirmLabel={action === 'hide' ? t('moderation.hide') : t('moderation.unhide')}
        loading={mut.isPending} error={mut.error} onConfirm={(reason) => reason && mut.mutate(reason)} />
      {transfer && l.owner_user_id && (
        <TransferDialog listing={l} onClose={() => setTransfer(false)}
          onDone={(n) => { setTransfer(false); setFlash(t('moderation.transfer.done', { n })); }} />
      )}
    </>
  );
}

const pretty = (v: unknown): string => {
  if (v === null || v === undefined || v === '') return '—';
  if (typeof v === 'number') return fmtNumber(v);
  if (typeof v === 'string' || typeof v === 'boolean') return String(v);
  return JSON.stringify(v);
};

/** Revision history with each submitted payload; original images only with listings.originals.view. */
function Revisions({ listing }: { listing: StaffListing }) {
  const { t } = useTranslation();
  const revisions = [...(listing.revisions ?? [])].sort((a, b) => b.revision_number - a.revision_number);
  return (
    <section className="border-t border-line">
      <SectionHeader icon={<History />} title={t('moderation.detail.revisions')} aside={<Badge>{fmtNumber(revisions.length)}</Badge>} />
      {revisions.length === 0 ? <p className={cn('pb-5 text-[13px] text-ink-500', GUTTER)}>{t('moderation.detail.noRevisions')}</p> : (
        <ol className={cn('space-y-2 pb-6', GUTTER)}>
          {revisions.map((r, i) => <RevisionItem key={r.id} listing={listing} revision={r} open={i === 0} />)}
        </ol>
      )}
    </section>
  );
}

const REVISION_TONE: Record<string, Tone> = { approved: 'green', rejected: 'red', changes_requested: 'sky', submitted: 'amber', superseded: 'neutral', draft: 'neutral' };

function RevisionItem({ listing, revision: r, open }: { listing: StaffListing; revision: ListingRevision; open: boolean }) {
  const { t } = useTranslation();
  const originals = can(usePermissions(), 'listings.originals.view');
  const images = [...r.images].sort((a, b) => a.display_order - b.display_order);
  return (
    <li>
      <details open={open} className="group rounded-xl border border-line">
        <summary className="flex cursor-pointer flex-wrap items-center gap-2 px-4 py-3 text-[13.5px]">
          <span className="font-semibold text-ink-950">{t('moderation.detail.revision', { n: r.revision_number })}</span>
          <Badge tone={REVISION_TONE[r.status] ?? 'neutral'}>{t(`moderation.revisionStatus.${r.status}`, { defaultValue: r.status })}</Badge>
          <span className="num ms-auto text-xs text-ink-500">{r.submitted_at ? fmtDateTime(r.submitted_at) : '—'}</span>
        </summary>
        <div className="space-y-4 border-t border-line px-4 py-3">
          {(r.decided_at || r.decision_reason_code || r.decision_note) && (
            <dl>
              <Prop label={t('moderation.detail.decision')}>
                <span className="num">{r.decided_at ? fmtDateTime(r.decided_at) : '—'}</span>
                {r.decision_reason_code && <> · <bdi className="num">{r.decision_reason_code}</bdi></>}
              </Prop>
              {r.decision_note && <Prop label={t('common.reason')}><span className="whitespace-pre-line">{r.decision_note}</span></Prop>}
            </dl>
          )}
          <div>
            <p className="mb-1 text-xs font-medium text-ink-500">{t('moderation.detail.payload')}</p>
            <dl>
              {Object.entries(r.payload).map(([k, v]) => (
                <Prop key={k} label={t(`review.fields.${k}`, { defaultValue: k })}><span className="whitespace-pre-line break-words">{pretty(v)}</span></Prop>
              ))}
            </dl>
          </div>
          <div>
            <p className="mb-2 flex items-center gap-1.5 text-xs font-medium text-ink-500"><Images className="size-3.5" aria-hidden />{t('moderation.detail.images', { n: images.length })}</p>
            {originals ? (
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
                {images.map((img) => (
                  <ProtectedImage key={img.id} queryKey={['listing-original', listing.id, img.id]}
                    load={() => api.moderation.originalImage(listing.id, img.id)}
                    alt={t('moderation.detail.originalAlt', { n: img.display_order + 1, reference: listing.reference })}
                    className="aspect-square rounded-lg border border-line" />
                ))}
              </div>
            ) : (
              <p className="flex items-center gap-1.5 text-xs text-ink-500"><Lock className="size-3.5" aria-hidden />{t('moderation.detail.originalsHint')}</p>
            )}
          </div>
        </div>
      </details>
    </li>
  );
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** POST /listings/transfer-to-office: the owner's individual listings move to their (verified) office, all or nothing. */
function TransferDialog({ listing, onClose, onDone }: { listing: StaffListing; onClose: () => void; onDone: (n: number) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canOffices = can(usePermissions(), 'organizations.view');
  const [officeSearch, setOfficeSearch] = useState('');
  const [officeId, setOfficeId] = useState('');
  const [selected, setSelected] = useState<Set<string>>(() => new Set([listing.id]));
  const [reason, setReason] = useState('');

  const offices = useQuery({
    queryKey: ['offices', 'transfer-picker', officeSearch],
    queryFn: () => api.offices.list({ search: officeSearch.trim() || undefined, verification_status: 'verified', per_page: 25 }),
    enabled: canOffices,
  });
  const owned = useQuery({
    queryKey: ['listings', { owner: listing.owner_user_id, publisher: 'owner' }],
    queryFn: () => api.moderation.listings({ owner_user_id: listing.owner_user_id!, publisher_type: 'owner', per_page: 100 }),
  });
  // The owner's own office comes first when it is in the list.
  const officeRows = [...(offices.data?.data ?? [])].sort((a, b) => Number(b.owner_user_id === listing.owner_user_id) - Number(a.owner_user_id === listing.owner_user_id));
  useEffect(() => {
    const mine = officeRows.find((o) => o.owner_user_id === listing.owner_user_id);
    if (mine && !officeId) setOfficeId(mine.id);
  }, [offices.data]); // eslint-disable-line react-hooks/exhaustive-deps

  const save = useMutation({
    mutationFn: () => api.moderation.transfer({ organization_id: officeId.trim(), listing_ids: [...selected], reason: reason.trim() }),
    onSuccess: (r) => {
      void qc.invalidateQueries({ queryKey: ['listings'] });
      onDone(r.transferred.length);
    },
  });

  const toggle = (id: string) => setSelected((s) => {
    const next = new Set(s);
    if (next.has(id)) next.delete(id); else if (next.size < 100) next.add(id);
    return next;
  });
  const valid = UUID.test(officeId.trim()) && selected.size > 0 && reason.trim().length >= 3;
  const rows = owned.data?.data ?? [];

  return (
    <Dialog open onClose={onClose} size="lg" title={t('moderation.transfer.title')} description={t('moderation.transfer.hint')}
      footer={(
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant="primary" loading={save.isPending} disabled={!valid} onClick={() => save.mutate()}>
            <ArrowRightLeft />{t('moderation.transfer.action')}
          </Button>
        </>
      )}>
      <div className="space-y-4">
        {canOffices ? (
          <Field label={t('moderation.transfer.office')} error={errorFor(save.error, 'organization_id')}>
            <div className="space-y-2">
              <SearchInput value={officeSearch} onChange={setOfficeSearch} placeholder={t('moderation.transfer.officeSearch')} />
              <Select value={officeId} onChange={(e) => setOfficeId(e.target.value)}>
                <option value="">{t('moderation.transfer.chooseOffice')}</option>
                {officeRows.map((o) => (
                  <option key={o.id} value={o.id}>{o.commercial_name}{o.owner_user_id === listing.owner_user_id ? ' ★' : ''}</option>
                ))}
                {officeId && !officeRows.some((o) => o.id === officeId) && <option value={officeId}>{officeId}</option>}
              </Select>
            </div>
          </Field>
        ) : (
          <Field label={t('moderation.transfer.officeId')} hint={t('moderation.transfer.officeIdHint')} error={errorFor(save.error, 'organization_id')}>
            <TextInput dir="ltr" value={officeId} onChange={(e) => setOfficeId(e.target.value)} autoComplete="off" spellCheck={false} />
          </Field>
        )}

        <Field label={t('moderation.transfer.listings')} hint={t('moderation.transfer.selected', { n: selected.size })}
          error={errorFor(save.error, 'listing_ids', 'listing_ids.*')}>
          {owned.isPending ? <Loading /> : rows.length === 0 ? <p className="text-[13px] text-ink-500">{t('moderation.transfer.noListings')}</p> : (
            <ul className="max-h-64 divide-y divide-line overflow-y-auto rounded-xl border border-line">
              {rows.map((r) => (
                <li key={r.id}>
                  <label className="flex cursor-pointer items-center gap-3 px-3 py-2 text-[13px] hover:bg-ink-100/40">
                    <input type="checkbox" className="size-4 accent-brand-600" checked={selected.has(r.id)} onChange={() => toggle(r.id)} />
                    <bdi className="num text-xs text-ink-500">{r.reference}</bdi>
                    <span className="min-w-0 flex-1 truncate text-ink-900">{r.title ?? '—'}</span>
                    <Visibility listing={r} compact />
                  </label>
                </li>
              ))}
            </ul>
          )}
        </Field>

        <Field label={t('moderation.transfer.reason')} hint={t('ui.reasonRequired')} error={errorFor(save.error, 'reason')}>
          <TextArea value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)} />
        </Field>
        <p className="text-xs text-ink-500">{t('moderation.transfer.allOrNothing')}</p>
        <FormError error={save.error} except={['organization_id', 'listing_ids', 'listing_ids.*', 'reason']} />
      </div>
    </Dialog>
  );
}

/* ---------------------------------------------------------------- Contact tasks (§21.7–21.8) */

function ContactTasks() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const staff = useStaffDirectory();
  const [status, setStatus] = useState<'open' | 'done'>('open');
  const [page, setPage] = useState(1);
  const [task, setTask] = useState<ContactTask | null>(null);
  const [note, setNote] = useState('');
  const [outcome, setOutcome] = useState<ContactOutcome | ''>('');
  const [flash, setFlash] = useState<string | null>(null);
  const q = useQuery({
    queryKey: ['listings', 'tasks', status, page],
    queryFn: () => api.moderation.contactTasks({ page, status }),
    placeholderData: keepPreviousData,
  });
  const mut = useMutation({
    mutationFn: () => api.moderation.resolveContactTask(task!.id, note.trim(), outcome || null),
    onSuccess: (r) => {
      setFlash(`${task!.listing.reference} · ${r.outcome ? t(`moderation.tasks.outcomes.${r.outcome}`) : t('moderation.tasks.statuses.done')}`);
      setTask(null);
      void qc.invalidateQueries({ queryKey: ['listings'] });
    },
  });
  const open = (row: ContactTask) => { mut.reset(); setNote(''); setOutcome(''); setTask(row); };
  const canCustomers = can(permissions, 'customers.view');

  return (
    <>
      <PageHeader icon={Home} title={t('moderation.tabs.tasks')} subtitle={t('moderation.tasks.explainer')} tabs={<ListingTabs />} />
      {flash && <Banner tone="green" compact icon={<CheckCircle2 />}>{flash}</Banner>}
      <FilterBar>
        <Segmented label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={(['open', 'done'] as const).map((s) => ({ value: s, label: t(`moderation.tasks.statuses.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')} emptyIcon={<PhoneCall />}
        columns={[
          { key: 'ref', header: t('moderation.cols.reference'), cell: (r) => <Link to={`/listings/${r.listing.id}`} className="num font-medium text-ink-950 hover:underline">{r.listing.reference}</Link> },
          {
            key: 'owner', header: t('moderation.cols.owner'), cell: (r) => canCustomers
              ? <Link to={`/team/customers/${r.listing.owner_user_id}`} className="text-[13px] font-medium text-brand-700 hover:underline">{t('moderation.tasks.ownerPage')}</Link>
              : <bdi className="num text-xs text-ink-500">{r.listing.owner_user_id.slice(0, 8)}</bdi>,
          },
          { key: 'at', header: t('ui.createdAt'), className: 'hidden md:table-cell', cell: (r) => <span className="num text-xs">{fmtDateTime(r.created_at)}</span> },
          { key: 'staff', header: t('ui.assign'), className: 'hidden lg:table-cell', cell: (r) => r.assigned_staff_id ? (staff.name(r.assigned_staff_id) ?? '—') : <span className="text-ink-400">{t('ui.unassigned')}</span> },
          ...(status === 'done' ? [
            { key: 'outcome', header: t('moderation.cols.outcome'), cell: (r: ContactTask) => r.outcome ? <Badge tone={r.outcome === 'available' ? 'green' : r.outcome === 'no_answer' ? 'amber' : 'neutral'}>{t(`moderation.tasks.outcomes.${r.outcome}`)}</Badge> : '—' },
            { key: 'note', header: t('moderation.tasks.note'), className: 'hidden md:table-cell', cell: (r: ContactTask) => <span className="line-clamp-2 max-w-sm text-xs text-ink-700">{r.resolution_note ?? '—'}</span> },
            { key: 'resolved', header: t('moderation.tasks.resolvedAt'), className: 'hidden xl:table-cell', cell: (r: ContactTask) => <span className="num text-xs">{r.resolved_at ? fmtDateTime(r.resolved_at) : '—'}</span> },
          ] : [
            { key: 'act', header: <span className="sr-only">{t('ui.actions')}</span>, className: 'text-end', cell: (r: ContactTask) => <Button size="sm" onClick={() => open(r)}>{t('moderation.resolve')}</Button> },
          ]),
        ]} />

      <Dialog open={!!task} onClose={() => setTask(null)} title={t('moderation.tasks.resolveTitle')} description={task?.listing.reference}
        footer={(
          <>
            <Button size="sm" variant="ghost" onClick={() => setTask(null)}>{t('common.cancel')}</Button>
            <Button size="sm" variant="primary" loading={mut.isPending} disabled={note.trim().length < 3} onClick={() => mut.mutate()}>{t('moderation.resolve')}</Button>
          </>
        )}>
        {task && (
          <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (note.trim().length >= 3) mut.mutate(); }}>
            <p className="flex items-start gap-2 rounded-lg bg-ink-100/60 px-3 py-2 text-xs text-ink-700">
              <PhoneCall className="mt-0.5 size-3.5 shrink-0" aria-hidden />
              <span>{t('moderation.tasks.phoneHint')}{canCustomers && <> <Link to={`/team/customers/${task.listing.owner_user_id}`} target="_blank" className="font-medium text-brand-700 hover:underline">{t('moderation.tasks.ownerPage')}</Link></>}</span>
            </p>
            <Field label={t('moderation.tasks.outcome')} hint={t('moderation.tasks.outcomeHint')} error={errorFor(mut.error, 'outcome')}>
              <Select value={outcome} onChange={(e) => setOutcome(e.target.value as ContactOutcome | '')}>
                <option value="">{t('moderation.tasks.noOutcome')}</option>
                {(['available', 'sold', 'rented', 'no_answer'] as const).map((o) => <option key={o} value={o}>{t(`moderation.tasks.outcomes.${o}`)}</option>)}
              </Select>
            </Field>
            <Field label={t('moderation.tasks.note')} hint={t('moderation.tasks.noteHint')} error={errorFor(mut.error, 'note')}>
              <TextArea value={note} maxLength={1000} onChange={(e) => setNote(e.target.value)} />
            </Field>
            <FormError error={mut.error} except={['note', 'outcome']} />
            <button type="submit" hidden />
          </form>
        )}
      </Dialog>
    </>
  );
}

/* ---------------------------------------------------------------- Settings (§21.3, §21.9) */

const SETTING_RANGES: Record<keyof ListingSettingsValues, [number, number]> = {
  availability_interval_days: [7, 180], availability_response_days: [1, 30], featured_duration_days: [1, 90],
};

function ListingSettings() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'listings.settings.manage');
  const q = useQuery({ queryKey: ['listings', 'settings'], queryFn: api.moderation.settings });
  const [form, setForm] = useState<Record<keyof ListingSettingsValues, string> | null>(null);
  const [saved, setSaved] = useState(false);
  const values = form ?? (q.data && {
    availability_interval_days: String(q.data.availability_interval_days),
    availability_response_days: String(q.data.availability_response_days),
    featured_duration_days: String(q.data.featured_duration_days),
  });
  const save = useMutation({
    mutationFn: () => {
      // Send only what changed; the server accepts any partial set.
      const changes: Partial<ListingSettingsValues> = {};
      for (const k of Object.keys(SETTING_RANGES) as (keyof ListingSettingsValues)[]) {
        const n = Number(values![k]);
        if (n !== q.data![k]) changes[k] = n;
      }
      return api.moderation.updateSettings(changes);
    },
    onSuccess: (s) => { qc.setQueryData(['listings', 'settings'], s); setForm(null); setSaved(true); },
  });

  const body = q.isPending ? <Loading /> : q.isError || !values ? <ErrorState error={q.error} onRetry={() => q.refetch()} /> : (() => {
    const keys = Object.keys(SETTING_RANGES) as (keyof ListingSettingsValues)[];
    const valid = keys.every((k) => {
      const n = Number(values[k]); const [min, max] = SETTING_RANGES[k];
      return values[k].trim() !== '' && Number.isInteger(n) && n >= min && n <= max;
    });
    return (
      <form className={cn('max-w-lg space-y-4 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); if (valid && form) save.mutate(); }}>
        {!canManage && <p className="flex items-center gap-1.5 text-[13px] text-ink-500"><Lock className="size-3.5" aria-hidden />{t('moderation.settings.readOnly')}</p>}
        {keys.map((key) => (
          <Field key={key} label={t(`moderation.settings.${key}`)} hint={t(`moderation.settings.hints.${key}`)} error={errorFor(save.error, key)}>
            <TextInput type="number" inputMode="numeric" step={1} min={SETTING_RANGES[key][0]} max={SETTING_RANGES[key][1]} disabled={!canManage}
              value={values[key]} className="w-40"
              onChange={(e) => { setSaved(false); setForm({ ...values, [key]: e.target.value }); }} />
          </Field>
        ))}
        <FormError error={save.error} except={keys} />
        {saved && <p role="status" className="flex items-center gap-1.5 text-[13px] text-green-700"><CheckCircle2 className="size-4" aria-hidden />{t('moderation.settings.saved')}</p>}
        {canManage && <Button type="submit" variant="primary" loading={save.isPending} disabled={!form || !valid}>{t('common.save')}</Button>}
      </form>
    );
  })();

  return (
    <>
      <PageHeader icon={Home} title={t('moderation.tabs.settings')} tabs={<ListingTabs />} />
      {body}
    </>
  );
}
