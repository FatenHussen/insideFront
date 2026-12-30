import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, ArrowUpDown, Building2, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronUp, ClipboardCheck,
  Copy, FileText, Flag, GitCompare, Keyboard, ListChecks, Lock, MapPin, Pencil, ShieldAlert, User, X,
} from 'lucide-react';
import { api, ApiError } from '@/api';
import type { Paginated, ReviewDecision, ReviewQueue, ReviewTask, ReviewTaskDetail, TaskQueue } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ActionBar, Banner, CELL, FitPage, GUTTER, PaneFill, PaneToolbar, Prop, SectionHeader } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Empty, ErrorState, Loading, SkeletonList } from '@/components/ui/States';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { fmtDateTime, fmtMoney, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { DuplicatesTable, ReportsTable } from './OtherQueues';
import { VerificationDetail, VerificationsTable } from './OfficeVerification';
import { RejectionReasons } from './Reasons';
import {
  Age, DecidedBanner, IconButton, Kbd, MOD, QUEUES, QUEUE_PERMISSION, Shortcut, shortId, useDecidedFlash, useShortcuts, type Decided,
} from './shared';

const isTaskQueue = (q: ReviewQueue): q is TaskQueue => q === 'new' || q === 'edited';

/**
 * FR-ADM-01 review queues. New and edited listings are review tasks (GET /reviews):
 * opening one claims it (POST /reviews/{task}/claim), leaving releases it, and the
 * decision carries the claim token. Duplicates and reports open in a dialog that claims
 * them the same way; office verification has its own detail screen; /review/reasons
 * manages the rejection reasons.
 */
export function ReviewPage() {
  const { queue: param, id } = useParams<{ queue?: string; id?: string }>();
  const { t } = useTranslation();
  const permissions = usePermissions();
  const visible = QUEUES.filter((q) => can(permissions, QUEUE_PERMISSION[q]));
  const counts = useQuery({ queryKey: ['review', 'counts'], queryFn: api.review.summary, enabled: can(permissions, 'listings.review') });
  // The rejection-reason list is readable by every reviewer; managing it needs rejection_reasons.manage.
  const showReasons = can(permissions, 'listings.review') || can(permissions, 'rejection_reasons.manage');
  const tabs = [
    ...visible.map((q) => ({ to: `/review/${q}`, label: t(`review.queues.${q}`), count: counts.data?.[q] })),
    ...(showReasons ? [{ to: '/review/reasons', label: t('moderation.review.reasonsTab') }] : []),
  ];

  if (param === 'reasons' && showReasons && !id) {
    return (
      <>
        <PageHeader icon={ClipboardCheck} title={t('moderation.review.reasons.title')} subtitle={t('moderation.review.reasons.subtitle')} tabs={<TabLinks items={tabs} />} />
        <RejectionReasons />
      </>
    );
  }
  const queue = visible.find((q) => q === param);
  if (!queue) return <Navigate to={visible[0] ? `/review/${visible[0]}` : showReasons ? '/review/reasons' : '/'} replace />;
  if (id && isTaskQueue(queue)) return <TaskDetail key={id} queue={queue} id={id} />;
  if (id && queue === 'offices') return <VerificationDetail key={id} id={id} />;

  return (
    <>
      <PageHeader icon={ClipboardCheck} title={t('review.title')} subtitle={t('review.subtitle')} tabs={<TabLinks items={tabs} />} />
      {isTaskQueue(queue) ? <TaskTable key={queue} queue={queue} />
        : queue === 'offices' ? <VerificationsTable />
        : queue === 'reported' ? <ReportsTable />
        : <DuplicatesTable />}
    </>
  );
}

/* ---------------------------------------------------------------- Queue */

function TaskTable({ queue }: { queue: TaskQueue }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const flash = useDecidedFlash();
  const list = useQuery({ queryKey: ['review', queue], queryFn: () => api.review.tasks(queue), refetchInterval: 30_000 });
  const items = list.data?.data ?? [];
  const first = items.find((i) => !i.read_only);

  useShortcuts({ KeyJ: () => { if (first) navigate(`/review/${queue}/${first.id}`); } });

  return (
    <div className="flex flex-1 flex-col">
      <DecidedBanner flash={flash} />
      {list.isPending ? <SkeletonList rows={7} /> : list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> :
        items.length === 0 ? (
          <PaneFill className="min-h-[420px]">
            <Empty icon={<CheckCircle2 />} message={t('review.queueClear')} description={t('review.queueClearHint')} />
          </PaneFill>
        ) : (
          <>
            <PaneToolbar>
              <span className="num font-medium text-ink-700">{t('review.inQueue', { n: list.data.meta.total })}</span>
              <span className="flex items-center gap-4">
                {first && <span className="hidden items-center gap-1.5 lg:inline-flex"><Kbd>J</Kbd>{t('review.selectHint')}</span>}
                <span className="inline-flex items-center gap-1"><ArrowUpDown className="size-3" aria-hidden />{t('review.oldestFirst')}</span>
              </span>
            </PaneToolbar>
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="border-b border-line text-[11.5px] text-ink-500">
                  <tr>
                    <th className={cn(CELL, 'py-2.5 text-start font-medium')}>{t('review.cols.listing')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-start font-medium md:table-cell')}>{t('review.cols.submittedAt')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-end font-medium sm:table-cell')}>{t('review.cols.waiting')}</th>
                    <th className={cn(CELL, 'w-10 py-2.5')}><span className="sr-only">{t('common.open')}</span></th>
                  </tr>
                </thead>
                <tbody className="rows-in divide-y divide-line border-b border-line">
                  {items.map((item) => {
                    const href = `/review/${queue}/${item.id}`;
                    return (
                      <tr key={item.id} onClick={() => navigate(href)}
                        className={cn('group cursor-pointer transition-colors hover:bg-ink-100/40', item.read_only && 'text-ink-500')}>
                        <td className={cn(CELL, 'py-3.5')}>
                          <Link to={href} onClick={(e) => e.stopPropagation()} className="font-medium text-ink-950 group-hover:underline group-hover:decoration-ink-300 group-hover:underline-offset-4">
                            {t('review.listingShort', { id: shortId(item.listing_id) })}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                            <span>{t(`review.queues.${item.queue}`)}</span>
                            <Age iso={item.submitted_at} className="sm:hidden" />
                          </div>
                        </td>
                        <td className={cn(CELL, 'num hidden py-3.5 text-ink-700 md:table-cell')}>{fmtDateTime(item.submitted_at)}</td>
                        <td className={cn(CELL, 'hidden py-3.5 text-end text-xs sm:table-cell')}><Age iso={item.submitted_at} /></td>
                        <td className={cn(CELL, 'py-3.5 text-end')}>
                          {item.read_only ? (
                            <span title={t('review.lockedByOther')} className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-amber-700">
                              <Lock className="size-3.5" aria-hidden /><span className="hidden lg:inline">{t('review.lockedByOther')}</span>
                            </span>
                          ) : (
                            <ChevronLeft aria-hidden className="inline size-4 text-ink-300 transition-colors group-hover:text-ink-700 ltr:rotate-180" />
                          )}
                        </td>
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

/* ---------------------------------------------------------------- Detail */

/** Releases are deferred one tick so React StrictMode's mount/unmount/mount does not drop a fresh claim. */
const pendingRelease = new Map<string, ReturnType<typeof setTimeout>>();

function useReleaseOnLeave(id: string, held: boolean) {
  const heldRef = useRef(held);
  useEffect(() => { heldRef.current = held; }, [held]);
  useEffect(() => {
    const scheduled = pendingRelease.get(id);
    if (scheduled) { clearTimeout(scheduled); pendingRelease.delete(id); }
    return () => {
      if (!heldRef.current) return;
      pendingRelease.set(id, setTimeout(() => {
        pendingRelease.delete(id);
        void api.review.release(id).catch(() => undefined);
      }, 0));
    };
  }, [id]);
}

function TaskDetail({ queue, id }: { queue: TaskQueue; id: string }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const flash = useDecidedFlash();
  const [dialog, setDialog] = useState<null | 'reject' | 'request_changes'>(null);
  const [decided, setDecided] = useState(false);

  const detail = useQuery({ queryKey: ['review', 'task', id], queryFn: () => api.review.task(id), refetchOnWindowFocus: false });
  const isOpen = detail.data?.task.status === 'open';

  // Opening an item claims it for this reviewer (FR-ADM-01 م.ق-4); leaving releases it.
  // Kept outside the ['review'] key so post-decision invalidation never re-claims it.
  const claim = useQuery({
    queryKey: ['review-claim', id], queryFn: () => api.review.claim(id), enabled: isOpen,
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false,
  });
  useReleaseOnLeave(id, claim.isSuccess && !decided);

  const reasons = useQuery({ queryKey: ['review', 'reasons'], queryFn: api.review.rejectionReasons, staleTime: 5 * 60_000 });
  const reasonChoices = (reasons.data ?? []).filter((r) => r.is_active)
    .map((r) => ({ value: r.code, label: i18n.language === 'en' ? r.label.en : r.label.ar }));

  // The queue drives position, prev/next and auto-advance.
  const list = useQuery({ queryKey: ['review', queue], queryFn: () => api.review.tasks(queue) });
  const items = list.data?.data ?? [];
  const index = items.findIndex((i) => i.id === id);
  const neighbour = (dir: 1 | -1) => {
    for (let i = index + dir; i >= 0 && i < items.length; i += dir) {
      const it = items[i]!;
      if (!it.read_only) return it;
    }
    return undefined;
  };
  const prev = neighbour(-1);
  const next = neighbour(1);
  const open = (it?: ReviewTask) => { if (it) navigate(`/review/${queue}/${it.id}`); };
  const back = () => navigate(`/review/${queue}`);

  const decide = useMutation({
    mutationFn: ({ decision, reasonCode, note }: { decision: ReviewDecision; reasonCode?: string; note?: string }) =>
      api.review.decide(id, { decision, claimToken: claim.data!.claim_token, reasonCode, note }),
    onSuccess: (_, { decision }) => {
      setDecided(true);
      const upNext = next ?? prev;
      qc.setQueryData<Paginated<ReviewTask>>(['review', queue], (old) => old && { ...old, data: old.data.filter((i) => i.id !== id) });
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      setDialog(null);
      const flashState: Decided = { labelKey: `review.decided.${decision}`, reference: detail.data?.listing.reference ?? '', advanced: !!upNext };
      navigate(upNext ? `/review/${queue}/${upNext.id}` : `/review/${queue}`, { state: { decided: flashState } });
    },
    onError: (error) => {
      // The 15-minute claim lapsed (or was taken over): claim again so the next attempt can succeed.
      if (error instanceof ApiError && error.code === 'REVIEW_CLAIM_REQUIRED') void claim.refetch();
    },
  });

  const canApprove = can(permissions, 'listings.approve');
  const canReject = can(permissions, 'listings.reject');
  const ready = claim.isSuccess && !decide.isPending;
  useShortcuts({
    KeyJ: () => open(next), KeyK: () => open(prev), Escape: back,
    KeyR: () => { if (ready && canReject) setDialog('reject'); },
    KeyC: () => { if (ready && canReject) setDialog('request_changes'); },
    'Mod+Enter': () => { if (ready && canApprove) decide.mutate({ decision: 'approve' }); },
  });

  return (
    <FitPage className="animate-fade-in">
      {/* Way back to the queue, and where this item sits in it. */}
      <div className={cn('flex h-12 shrink-0 items-center justify-between gap-3 border-b border-line bg-surface', GUTTER)}>
        <Link to={`/review/${queue}`} className="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink-500 transition-colors hover:text-ink-950">
          <ArrowLeft className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden />
          <span className="truncate">{t('review.backTo', { queue: t(`review.queues.${queue}`) })}</span>
        </Link>
        <div className="flex shrink-0 items-center gap-2">
          {index !== -1 && <span className="num text-xs text-ink-500">{t('review.position', { i: index + 1, n: items.length })}</span>}
          <div className="flex items-center">
            <IconButton label={`${t('review.prev')} (K)`} disabled={!prev} onClick={() => open(prev)}><ChevronUp /></IconButton>
            <IconButton label={`${t('review.next')} (J)`} disabled={!next} onClick={() => open(next)}><ChevronDown /></IconButton>
          </div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto">
        <DecidedBanner flash={flash} />
        {detail.isPending ? <PaneFill className="min-h-[420px]"><Loading /></PaneFill>
          : detail.isError ? <PaneFill className="min-h-[420px]"><ErrorState error={detail.error} onRetry={() => detail.refetch()} /></PaneFill>
          : (
            <>
              <ClaimBanner isOpen={isOpen} claim={claim} onNext={next ? () => open(next) : undefined} />
              <ListingReview detail={detail.data} />
            </>
          )}
      </div>

      {claim.isSuccess && (canApprove || canReject) && (
        <ActionBar>
          <div className="me-auto min-w-0 text-[13px]">
            {decide.isError && !dialog && (
              <span role="alert" className="inline-flex items-center gap-2 text-red-700"><AlertTriangle className="size-4 shrink-0" />{(decide.error as ApiError).message}</span>
            )}
          </div>
          {canReject && <Button variant="danger" aria-keyshortcuts="R" onClick={() => setDialog('reject')}><X />{t('review.reject')}<Kbd>R</Kbd></Button>}
          {canReject && <Button aria-keyshortcuts="C" onClick={() => setDialog('request_changes')}><Pencil />{t('review.requestChanges')}<Kbd>C</Kbd></Button>}
          {canApprove && (
            <Button variant="primary" aria-keyshortcuts="Control+Enter Meta+Enter" loading={decide.isPending && !dialog} onClick={() => decide.mutate({ decision: 'approve' })}>
              <Check />{t('review.approve')}<Kbd onBrand>{MOD} ↵</Kbd>
            </Button>
          )}
        </ActionBar>
      )}

      <ReasonDialog
        open={dialog !== null}
        title={dialog === 'reject' ? t('review.rejectTitle') : t('review.changesTitle')}
        hint={reasons.isError ? t('review.reasonsUnavailable') : t('review.reasonHint')}
        // The publisher sees last_review.note after the reason label: it is not an internal note.
        noteLabel={t('review.publisherNote')}
        noteHint={t('review.publisherNoteHint')}
        confirmLabel={dialog === 'reject' ? t('review.reject') : t('review.requestChanges')}
        danger={dialog === 'reject'}
        loading={decide.isPending}
        error={decide.error}
        reasons={reasonChoices}
        onClose={() => setDialog(null)}
        onConfirm={({ reason, note }) => decide.mutate({ decision: dialog!, reasonCode: reason, note })}
      />
    </FitPage>
  );
}

function ClaimBanner({ isOpen, claim, onNext }: { isOpen: boolean; claim: { isSuccess: boolean; isPending: boolean; error: unknown }; onNext?: () => void }) {
  const { t } = useTranslation();
  if (!isOpen) return <Banner tone="sky" compact icon={<Lock />}>{t('review.closedItem')}</Banner>;
  if (claim.isSuccess) {
    return (
      <Banner tone="brand" compact icon={
        <span className="relative mt-[3px] flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand-500/50" /><span className="relative size-2 rounded-full bg-brand-500" /></span>
      }>{t('review.youHold')}</Banner>
    );
  }
  if (claim.error) {
    const locked = claim.error instanceof ApiError && claim.error.code === 'REVIEW_TASK_LOCKED';
    return (
      <Banner tone="amber" icon={<Lock />}>
        <span className="me-3">{locked ? t('review.lockedReadOnly') : (claim.error instanceof ApiError ? claim.error.message : t('errors.UNKNOWN'))}</span>
        {onNext && <button type="button" onClick={onNext} className="font-semibold underline underline-offset-2">{t('review.next')}</button>}
      </Banner>
    );
  }
  return <Banner tone="sky" compact icon={<Lock />}>{t('review.claiming')}</Banner>;
}

/* ---------------------------------------------------------------- Listing content */

const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v : undefined);
const num = (v: unknown) => (typeof v === 'number' ? v : typeof v === 'string' && v.trim() !== '' && !Number.isNaN(Number(v)) ? Number(v) : undefined);

/** Renders a payload value for the diff table. */
function display(field: string, value: unknown): string {
  if (value === null || value === undefined || value === '') return '—';
  if (field === 'images' && typeof value === 'object') {
    const v = value as { count?: number; added?: number; removed?: number };
    return v.added !== undefined ? `${v.count ?? 0} (+${v.added} / −${v.removed ?? 0})` : String(v.count ?? 0);
  }
  if (typeof value === 'number') return fmtNumber(value);
  if (typeof value === 'string') return value;
  return JSON.stringify(value);
}

function ListingReview({ detail }: { detail: ReviewTaskDetail }) {
  const { t } = useTranslation();
  const { task, listing, submitted, changes, duplicates } = detail;
  const p = submitted.payload;
  const title = str(p.title_ar) ?? str(p.title_en) ?? listing.reference;
  const price = num(p.price_amount);
  const currency = str(p.price_currency) ?? 'USD';
  const area = num(p.area_sqm);
  const photos = submitted.images.length;
  const photosOk = photos >= 3 && photos <= 20;
  const owner = listing.publisher_type === 'owner';
  const topDuplicate = duplicates[0];
  const changed = changes ? Object.entries(changes) : [];

  const checks: { ok: boolean; label: string; detail?: ReactNode }[] = [
    { ok: photosOk, label: t('review.checkPhotos'), detail: <bdi dir="ltr">{photos} / 3–20</bdi> },
    { ok: duplicates.length === 0, label: t('review.checkDuplicate'), detail: topDuplicate && <>{Math.round(topDuplicate.score * 100)}% {t('review.similarity')}</> },
    { ok: detail.open_reports === 0, label: t('review.checkReports'), detail: detail.open_reports > 0 ? t('review.openReports', { n: detail.open_reports }) : undefined },
  ];
  const passed = checks.filter((c) => c.ok).length;

  const rows: [string, ReactNode][] = [
    [t('review.fields.rooms'), num(p.rooms) !== undefined ? fmtNumber(num(p.rooms)!) : undefined],
    [t('review.fields.bathrooms'), num(p.bathrooms) !== undefined ? fmtNumber(num(p.bathrooms)!) : undefined],
    [t('review.fields.floor'), num(p.floor) !== undefined ? fmtNumber(num(p.floor)!) : undefined],
    [t('review.fields.furnishing'), str(p.furnishing) && t(`review.furnishing.${str(p.furnishing)}`, { defaultValue: str(p.furnishing) })],
    [t('review.fields.area_sqm'), area !== undefined ? `${fmtNumber(area)} ${t('review.area')}` : undefined],
    [t('review.photosLabel'), <span className={cn(!photosOk && 'font-medium text-red-700')}>{fmtNumber(photos)}</span>],
    [t('review.revision'), fmtNumber(submitted.revision_number)],
    [t('review.submittedAt'), fmtDateTime(task.submitted_at)],
  ];
  const facts = rows.filter(([, value]) => value !== undefined && value !== '');

  return (
    <>
      {detail.open_reports > 0 && <Banner tone="red" icon={<Flag />}>{t('review.openReports', { n: detail.open_reports })}</Banner>}
      {topDuplicate && (
        <Banner tone="amber" icon={<Copy />}>
          {t('review.duplicateOf')} <b className="num">{shortId(topDuplicate.similar_listing_id)}</b> — <span className="num font-semibold">{Math.round(topDuplicate.score * 100)}%</span> {t('review.similarity')}
        </Banner>
      )}
      {owner && <Banner tone="sky" icon={<ShieldAlert />}>{t('review.ownerNotice')}</Banner>}

      <header className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-b border-line py-7', GUTTER)}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <bdi className="num text-xs font-medium text-ink-500">{listing.reference}</bdi>
            <Badge>{t(`review.queues.${task.queue}`)}</Badge>
          </div>
          <h1 className="mt-2.5 text-[22px] font-semibold leading-snug tracking-tight text-ink-950 sm:text-2xl">{title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-500">
            {str(p.address_line) && <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-ink-400" aria-hidden />{str(p.address_line)}</span>}
            <span className="inline-flex items-center gap-1.5">
              {owner ? <User className="size-3.5 text-ink-400" aria-hidden /> : <Building2 className="size-3.5 text-ink-400" aria-hidden />}
              {owner ? t('common.owner') : t('common.office')}
            </span>
            <Age iso={task.submitted_at} />
          </div>
        </div>
        {price !== undefined && (
          <div className="num text-end">
            <div className="text-[32px] font-semibold leading-none tracking-tight text-ink-950">{fmtMoney(price, currency)}</div>
            {area ? <div className="mt-2 text-xs text-ink-500">{fmtMoney(Math.round(price / area), currency)} / {t('review.area')}</div> : null}
          </div>
        )}
      </header>

      <div className="grid flex-1 gap-px bg-line lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] [&>*]:bg-surface">
        <div className="min-w-0">
          {changed.length > 0 && (
            <section className="border-b border-line">
              <SectionHeader icon={<GitCompare />} title={t('review.diff')} aside={<Badge tone="amber">{t('review.changedFields', { n: changed.length })}</Badge>} />
              <div className="overflow-x-auto">
                <table className="w-full border-t border-line text-[13.5px]">
                  <thead className="bg-paper text-xs text-ink-500">
                    <tr>
                      <th className={cn('w-1/4 py-2.5 text-start font-medium', CELL)} />
                      <th className={cn('py-2.5 text-start font-medium', CELL)}>{t('review.before')}</th>
                      <th className={cn('py-2.5 text-start font-medium', CELL)}>{t('review.after')}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-line border-t border-line">
                    {changed.map(([field, d]) => (
                      <tr key={field}>
                        <td className={cn('py-3 font-medium text-ink-700', CELL)}>{t(`review.fields.${field}`, { defaultValue: field })}</td>
                        <td className={cn('py-3 text-red-700 line-through decoration-red-700/40', CELL)}>{display(field, d.before)}</td>
                        <td className={cn('bg-green-50 py-3 font-medium text-green-700', CELL)}>{display(field, d.after)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <SectionHeader icon={<FileText />} title={t('review.details')} />
            {str(p.description) && <p className={cn('whitespace-pre-line pb-4 text-[13.5px] leading-relaxed text-ink-800', GUTTER)}>{str(p.description)}</p>}
            <dl className={cn('pb-3', GUTTER)}>
              {facts.map(([label, value]) => <Prop key={label} label={label}><span className="num">{value}</span></Prop>)}
            </dl>
          </section>
        </div>

        <aside className="min-w-0">
          <SectionHeader icon={<ListChecks />} title={t('review.checks')}
            aside={<Badge tone={passed === checks.length ? 'green' : 'amber'}>{t('review.checksPassed', { n: passed, total: checks.length })}</Badge>} />
          <ul className={cn('pb-3', GUTTER)}>
            {checks.map((c) => (
              <li key={c.label} className="flex min-h-12 items-start gap-3 border-t border-line py-3">
                {c.ok
                  ? <CheckCircle2 className="mt-0.5 size-4 shrink-0 text-green-600" aria-hidden />
                  : <AlertTriangle className="mt-0.5 size-4 shrink-0 text-amber-700" aria-hidden />}
                <div className="min-w-0 flex-1">
                  <p className={cn('text-[13.5px]', c.ok ? 'text-ink-900' : 'font-medium text-ink-950')}>{c.label}</p>
                  {c.detail && <p className="num mt-0.5 text-xs text-ink-500">{c.detail}</p>}
                </div>
              </li>
            ))}
          </ul>

          <div className="hidden border-t border-line lg:block">
            <SectionHeader icon={<Keyboard />} title={t('review.shortcuts')} />
            <dl className={cn('space-y-2.5 pb-5 text-[13px]', GUTTER)}>
              <Shortcut keys={['J', 'K']} label={t('review.navigate')} />
              <Shortcut keys={[`${MOD} ↵`]} label={t('review.approve')} />
              <Shortcut keys={['C']} label={t('review.requestChanges')} />
              <Shortcut keys={['R']} label={t('review.reject')} />
              <Shortcut keys={['Esc']} label={t('common.back')} />
            </dl>
          </div>
        </aside>
      </div>
    </>
  );
}
