import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, Navigate, useLocation, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import {
  AlertTriangle, ArrowLeft, ArrowUpDown, Building2, Check, CheckCircle2, ChevronDown, ChevronLeft, ChevronUp, ClipboardCheck,
  Clock, Copy, FileText, Flag, GitCompare, Keyboard, ListChecks, Lock, MapPin, Pencil, ShieldAlert, User, X,
} from 'lucide-react';
import { api, type ApiError } from '@/api';
import type { Paginated, ReviewDecision, ReviewItem, ReviewQueue } from '@/domain/types';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { ActionBar, Banner, CELL, FitPage, GUTTER, PaneFill, PaneToolbar, Prop, SectionHeader } from '@/components/ui/Section';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Avatar } from '@/components/ui/Avatar';
import { Empty, ErrorState, Loading, SkeletonList } from '@/components/ui/States';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { fmtDateTime, fmtNumber, fmtRelative, fmtUsd } from '@/lib/format';
import { cn } from '@/lib/cn';
import { useCurrentUser } from '@/features/auth/sessionStore';

const QUEUES: ReviewQueue[] = ['new', 'edited', 'duplicate', 'reported', 'offices'];

/** Wait-time thresholds (hours) behind the ageing colours. Placeholder until the review SLA is fixed. */
const SLA = { warn: 4, breach: 12 };
type Sla = 'ok' | 'warn' | 'breach';
const slaOf = (iso: string): Sla => {
  const h = (Date.now() - new Date(iso).getTime()) / 3_600_000;
  return h >= SLA.breach ? 'breach' : h >= SLA.warn ? 'warn' : 'ok';
};

const MOD = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform) ? '⌘' : 'Ctrl';

type Decided = { decision: ReviewDecision; reference: string; advanced: boolean };

/**
 * Single-key shortcuts. Matched on `e.code` (the physical key) so they work on the Arabic
 * layout too; ignored while typing or while a dialog is open.
 */
function useShortcuts(map: Record<string, () => void>) {
  const ref = useRef(map);
  useEffect(() => { ref.current = map; });
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement | null;
      if (e.defaultPrevented || e.altKey || e.shiftKey || el?.isContentEditable) return;
      if (/^(INPUT|TEXTAREA|SELECT)$/.test(el?.tagName ?? '') || document.querySelector('dialog[open]')) return;
      const fn = ref.current[`${e.metaKey || e.ctrlKey ? 'Mod+' : ''}${e.code}`];
      if (fn) { e.preventDefault(); fn(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);
}

/** The "decision recorded" confirmation, carried across the navigation in history state. */
function useDecidedFlash() {
  const location = useLocation();
  const navigate = useNavigate();
  const [flash, setFlash] = useState<Decided | null>(() => (location.state as { decided?: Decided } | null)?.decided ?? null);
  useEffect(() => {
    if (!flash) return;
    // Drop it from history so a reload doesn't replay it.
    navigate(location.pathname, { replace: true, state: null });
    const timer = setTimeout(() => setFlash(null), 5000);
    return () => clearTimeout(timer);
  }, [flash]);
  return flash;
}

export function ReviewPage() {
  const { queue, id } = useParams<{ queue: ReviewQueue; id?: string }>();
  const { t } = useTranslation();
  const counts = useQuery({ queryKey: ['review', 'counts'], queryFn: api.review.counts });
  if (!queue || !QUEUES.includes(queue)) return <Navigate to="/review/new" replace />;
  if (id) return <ReviewDetail key={id} queue={queue} id={Number(id)} />;

  return (
    <>
      <PageHeader icon={ClipboardCheck} title={t('review.title')} subtitle={t('review.subtitle')}
        tabs={<TabLinks items={QUEUES.map((q) => ({ to: `/review/${q}`, label: t(`review.queues.${q}`), count: counts.data?.[q] }))} />} />
      <QueueTable key={queue} queue={queue} />
    </>
  );
}

/* ---------------------------------------------------------------- Queue */

function QueueTable({ queue }: { queue: ReviewQueue }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const user = useCurrentUser();
  const flash = useDecidedFlash();
  const list = useQuery({ queryKey: ['review', queue], queryFn: () => api.review.list(queue), refetchInterval: 30_000 });
  const items = list.data?.data ?? [];
  const lockedByOther = (i: ReviewItem) => !!i.lockedBy && i.lockedBy.id !== user?.id;
  const first = items.find((i) => !lockedByOther(i));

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
              <span className="num font-medium text-ink-700">{t('review.inQueue', { n: items.length })}</span>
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
                    <th className={cn(CELL, 'hidden py-2.5 text-start font-medium md:table-cell')}>{t('review.cols.publisher')}</th>
                    <th className={cn(CELL, 'py-2.5 text-end font-medium')}>{t('review.cols.price')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-end font-medium xl:table-cell')}>{t('review.cols.area')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-end font-medium xl:table-cell')}>{t('review.cols.photos')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-end font-medium sm:table-cell')}>{t('review.cols.waiting')}</th>
                    <th className={cn(CELL, 'w-10 py-2.5')}><span className="sr-only">{t('common.open')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-b border-line">
                  {items.map((item) => {
                    const l = item.listing;
                    const other = lockedByOther(item);
                    const href = `/review/${queue}/${item.id}`;
                    const photosOk = l.photos >= 3 && l.photos <= 20;
                    return (
                      <tr key={item.id} onClick={() => navigate(href)}
                        className={cn('group cursor-pointer transition-colors hover:bg-ink-100/40', other && 'text-ink-500')}>
                        <td className={cn(CELL, 'max-w-0 py-3.5 sm:max-w-none')}>
                          <Link to={href} onClick={(e) => e.stopPropagation()} className="line-clamp-1 font-medium text-ink-950 group-hover:underline group-hover:decoration-ink-300 group-hover:underline-offset-4">
                            {l.title}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                            <bdi className="num font-medium text-ink-700">{l.reference}</bdi>
                            <span aria-hidden className="text-ink-300">•</span>
                            <span className="inline-flex items-center gap-1.5">
                              <span aria-hidden className={cn('size-1.5 rounded-full', l.purpose === 'sale' ? 'bg-brand-500' : 'bg-sky-500')} />
                              {t(`common.${l.purpose}`)}
                            </span>
                            <Age iso={item.submittedAt} className="sm:hidden" />
                          </div>
                        </td>
                        <td className={cn(CELL, 'hidden py-3.5 md:table-cell')}>
                          <span className="flex items-center gap-2 text-ink-800">
                            <Avatar name={l.publisherName} size="xs" /><bdi className="truncate">{l.publisherName}</bdi>
                          </span>
                        </td>
                        <td className={cn(CELL, 'num whitespace-nowrap py-3.5 text-end font-medium text-ink-950')}>
                          {fmtUsd(l.priceUsd)}
                          {l.purpose === 'rent' && <div className="text-[11px] font-normal text-ink-400">{t('common.perMonth')}</div>}
                        </td>
                        <td className={cn(CELL, 'num hidden whitespace-nowrap py-3.5 text-end text-ink-700 xl:table-cell')}>
                          {fmtNumber(l.areaM2)} <span className="text-ink-400">{t('review.area')}</span>
                        </td>
                        <td className={cn(CELL, 'num hidden py-3.5 text-end xl:table-cell', photosOk ? 'text-ink-700' : 'font-medium text-red-700')}>
                          <span className="inline-flex items-center gap-1">{!photosOk && <AlertTriangle className="size-3.5" aria-hidden />}{l.photos}</span>
                        </td>
                        <td className={cn(CELL, 'hidden py-3.5 text-end text-xs sm:table-cell')}><Age iso={item.submittedAt} /></td>
                        <td className={cn(CELL, 'py-3.5 text-end')}>
                          {other ? (
                            <span title={`${t('review.lockedBy')} ${item.lockedBy!.name}`} className="inline-flex items-center gap-1 whitespace-nowrap text-xs text-amber-700">
                              <Lock className="size-3.5" aria-hidden /><span className="hidden lg:inline">{item.lockedBy!.name}</span>
                              <span className="sr-only lg:hidden">{`${t('review.lockedBy')} ${item.lockedBy!.name}`}</span>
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

function ReviewDetail({ queue, id }: { queue: ReviewQueue; id: number }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const user = useCurrentUser();
  const flash = useDecidedFlash();
  const [dialog, setDialog] = useState<null | 'reject' | 'request_changes'>(null);

  // Opening an item locks it to this reviewer (FR-ADM-01 م.ق-4); leaving releases it.
  // Kept outside the ['review'] key so post-decision invalidation never re-locks it.
  const lock = useQuery({
    queryKey: ['review-lock', id], queryFn: () => api.review.lock(id),
    retry: false, staleTime: Infinity, gcTime: 0, refetchOnWindowFocus: false,
  });
  useEffect(() => () => { void api.review.release(id); }, [id]);

  // The queue drives position, prev/next and auto-advance.
  const list = useQuery({ queryKey: ['review', queue], queryFn: () => api.review.list(queue) });
  const items = list.data?.data ?? [];
  const index = items.findIndex((i) => i.id === id);
  const neighbour = (dir: 1 | -1) => {
    for (let i = index + dir; i >= 0 && i < items.length; i += dir) {
      const it = items[i]!;
      if (!it.lockedBy || it.lockedBy.id === user?.id) return it;
    }
    return undefined;
  };
  const prev = neighbour(-1);
  const next = neighbour(1);
  const open = (it?: ReviewItem) => { if (it) navigate(`/review/${queue}/${it.id}`); };
  const back = () => navigate(`/review/${queue}`);

  const decide = useMutation({
    mutationFn: ({ decision, reason }: { decision: ReviewDecision; reason?: string }) => api.review.decide(id, decision, reason),
    onSuccess: (_, { decision }) => {
      const upNext = next ?? prev;
      qc.setQueryData<Paginated<ReviewItem>>(['review', queue], (old) => old && { ...old, data: old.data.filter((i) => i.id !== id) });
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      setDialog(null);
      const decided: Decided = { decision, reference: lock.data?.listing.reference ?? '', advanced: !!upNext };
      navigate(upNext ? `/review/${queue}/${upNext.id}` : `/review/${queue}`, { state: { decided } });
    },
  });

  const ready = lock.isSuccess && !decide.isPending;
  useShortcuts({
    KeyJ: () => open(next), KeyK: () => open(prev), Escape: back,
    KeyR: () => { if (ready) setDialog('reject'); },
    KeyC: () => { if (ready) setDialog('request_changes'); },
    'Mod+Enter': () => { if (ready) decide.mutate({ decision: 'approve' }); },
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
        {lock.isPending ? <PaneFill className="min-h-[420px]"><Loading /></PaneFill> : lock.isError ? (
          <PaneFill className="min-h-[420px]">
            <div role="alert" className="flex flex-col items-center gap-3 px-6 text-center">
              <div className="grid size-12 place-items-center rounded-xl bg-amber-100/70 text-amber-700"><Lock className="size-5" aria-hidden /></div>
              <p className="max-w-sm text-[13.5px] font-medium text-ink-900">{(lock.error as ApiError).message}</p>
              <div className="flex gap-2">
                <Button size="sm" onClick={back}><ArrowLeft className="rtl:-scale-x-100" />{t('common.back')}</Button>
                {next && <Button size="sm" variant="dark" onClick={() => open(next)}>{t('review.next')}<ChevronDown /></Button>}
              </div>
            </div>
          </PaneFill>
        ) : <ListingReview item={lock.data} />}
      </div>

      {lock.isSuccess && (
        <ActionBar>
          <div className="me-auto min-w-0 text-[13px]">
            {decide.isError && !dialog && (
              <span role="alert" className="inline-flex items-center gap-2 text-red-700"><AlertTriangle className="size-4 shrink-0" />{(decide.error as ApiError).message}</span>
            )}
          </div>
          <Button variant="danger" aria-keyshortcuts="R" onClick={() => setDialog('reject')}><X />{t('review.reject')}<Kbd>R</Kbd></Button>
          <Button aria-keyshortcuts="C" onClick={() => setDialog('request_changes')}><Pencil />{t('review.requestChanges')}<Kbd>C</Kbd></Button>
          <Button variant="primary" aria-keyshortcuts="Control+Enter Meta+Enter" loading={decide.isPending && !dialog} onClick={() => decide.mutate({ decision: 'approve' })}>
            <Check />{t('review.approve')}<Kbd onBrand>{MOD} ↵</Kbd>
          </Button>
        </ActionBar>
      )}

      <ReasonDialog
        open={dialog !== null}
        title={dialog === 'reject' ? t('review.rejectTitle') : t('review.changesTitle')}
        hint={t('review.reasonHint')}
        confirmLabel={dialog === 'reject' ? t('review.reject') : t('review.requestChanges')}
        danger={dialog === 'reject'}
        loading={decide.isPending}
        error={decide.error as ApiError | null}
        onClose={() => setDialog(null)}
        onConfirm={(reason) => decide.mutate({ decision: dialog!, reason })}
      />
    </FitPage>
  );
}

function ListingReview({ item }: { item: ReviewItem }) {
  const { t } = useTranslation();
  const l = item.listing;
  const sale = l.purpose === 'sale';
  const owner = l.publisherType === 'owner';
  const photosOk = l.photos >= 3 && l.photos <= 20;
  const pricePerM2 = Math.round(l.priceUsd / l.areaM2);
  const dupPct = item.duplicateOf ? Math.round(item.duplicateOf.similarity * 100) : 0;

  const checks: { ok: boolean; label: string; detail?: ReactNode }[] = [
    { ok: photosOk, label: t('review.checkPhotos'), detail: <bdi dir="ltr">{l.photos} / 3–20</bdi> },
    { ok: !item.duplicateOf, label: t('review.checkDuplicate'), detail: item.duplicateOf && <>{dupPct}% {t('review.similarity')} · <bdi>{item.duplicateOf.reference}</bdi></> },
    { ok: !item.reportReason, label: t('review.checkReports'), detail: item.reportReason },
  ];
  const passed = checks.filter((c) => c.ok).length;

  return (
    <>
      <Banner tone="brand" compact icon={
        <span className="relative mt-[3px] flex size-2"><span className="absolute inset-0 animate-ping rounded-full bg-brand-500/50" /><span className="relative size-2 rounded-full bg-brand-500" /></span>
      }>
        {t('review.youHold')}
      </Banner>
      {item.reportReason && <Banner tone="red" icon={<Flag />}><b className="font-semibold">{t('review.report')}:</b> {item.reportReason}</Banner>}
      {item.duplicateOf && (
        <Banner tone="amber" icon={<Copy />}>
          {t('review.duplicateOf')} <b className="num">{item.duplicateOf.reference}</b> — <span className="num font-semibold">{dupPct}%</span> {t('review.similarity')}
        </Banner>
      )}
      {owner && <Banner tone="sky" icon={<ShieldAlert />}>{t('review.ownerNotice')}</Banner>}

      <header className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-b border-line py-7', GUTTER)}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <bdi className="num text-xs font-medium text-ink-500">{l.reference}</bdi>
            <Badge tone={sale ? 'brand' : 'sky'} dot>{t(`common.${l.purpose}`)}</Badge>
            <Badge>{l.propertyType}</Badge>
          </div>
          <h1 className="mt-2.5 text-[22px] font-semibold leading-snug tracking-tight text-ink-950 sm:text-2xl">{l.title}</h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-500">
            <span className="inline-flex items-center gap-1.5"><MapPin className="size-3.5 text-ink-400" aria-hidden />{l.neighborhood}</span>
            <span className="inline-flex items-center gap-1.5">
              {owner ? <User className="size-3.5 text-ink-400" aria-hidden /> : <Building2 className="size-3.5 text-ink-400" aria-hidden />}
              <bdi>{l.publisherName}</bdi>
            </span>
            <Age iso={item.submittedAt} />
          </div>
        </div>
        <div className="num text-end">
          <div className="text-[32px] font-semibold leading-none tracking-tight text-ink-950">{fmtUsd(l.priceUsd)}</div>
          <div className="mt-2 text-xs text-ink-500">{sale ? <>{fmtUsd(pricePerM2)} / {t('review.area')}</> : t('common.perMonth')}</div>
        </div>
      </header>

      <div className="grid flex-1 gap-px bg-line lg:grid-cols-[minmax(0,1fr)_minmax(300px,380px)] [&>*]:bg-surface">
        <div className="min-w-0">
          {item.diff && (
            <section className="border-b border-line">
              <SectionHeader icon={<GitCompare />} title={t('review.diff')} aside={<Badge tone="amber">{t('review.changedFields', { n: item.diff.length })}</Badge>} />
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
                    {item.diff.map((d) => (
                      <tr key={d.field}>
                        <td className={cn('py-3 font-medium text-ink-700', CELL)}>{d.field}</td>
                        <td className={cn('py-3 text-red-700 line-through decoration-red-700/40', CELL)}>{d.before}</td>
                        <td className={cn('bg-green-50 py-3 font-medium text-green-700', CELL)}>{d.after}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          <section>
            <SectionHeader icon={<FileText />} title={t('review.details')} />
            <dl className={cn('pb-3', GUTTER)}>
              <Prop label={t('review.publisher')}>
                <span className="inline-flex items-center gap-2">
                  <Avatar name={l.publisherName} size="xs" /><bdi className="font-medium">{l.publisherName}</bdi>
                  <Badge>{owner ? t('common.owner') : t('common.office')}</Badge>
                </span>
              </Prop>
              <Prop label={t('review.propertyType')}>{l.propertyType}</Prop>
              <Prop label={t('review.neighborhood')}>{l.neighborhood}</Prop>
              <Prop label={t('review.areaLabel')}><span className="num">{fmtNumber(l.areaM2)} {t('review.area')}</span></Prop>
              {sale && <Prop label={t('review.pricePerM2')}><span className="num">{fmtUsd(pricePerM2)}</span></Prop>}
              <Prop label={t('review.photosLabel')}><span className={cn('num', !photosOk && 'font-medium text-red-700')}>{l.photos}</span></Prop>
              <Prop label={t('review.submittedAt')}><span className="num">{fmtDateTime(item.submittedAt)}</span></Prop>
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

/* ---------------------------------------------------------------- Bits */

function DecidedBanner({ flash }: { flash: Decided | null }) {
  const { t } = useTranslation();
  return (
    <div role="status" aria-live="polite">
      {flash && (
        <Banner tone="green" compact icon={<CheckCircle2 />}>
          {t(`review.decided.${flash.decision}`)} · <bdi className="num">{flash.reference}</bdi>
          {flash.advanced && <span className="font-normal opacity-80"> — {t('review.nextOpened')}</span>}
        </Banner>
      )}
    </div>
  );
}

function Age({ iso, className }: { iso: string; className?: string }) {
  const { t } = useTranslation();
  const sla = slaOf(iso);
  const hint = sla === 'ok' ? undefined : t(sla === 'warn' ? 'review.slaWarn' : 'review.slaBreach');
  return (
    <span title={hint} className={cn(
      'num inline-flex items-center gap-1.5 whitespace-nowrap',
      { ok: 'text-ink-500', warn: 'text-amber-700', breach: 'font-medium text-red-700' }[sla], className,
    )}>
      {sla === 'ok' ? <Clock className="size-3.5 text-ink-400" aria-hidden /> : <span aria-hidden className="size-1.5 rounded-full bg-current" />}
      <bdi>{fmtRelative(iso)}</bdi>
      {hint && <span className="sr-only"> — {hint}</span>}
    </span>
  );
}

function Kbd({ children, onBrand }: { children: ReactNode; onBrand?: boolean }) {
  return (
    <kbd dir="ltr" className={cn(
      'ms-1 hidden h-5 min-w-5 place-items-center rounded-[5px] px-1 font-sans text-[10.5px] font-medium leading-none lg:inline-grid',
      onBrand ? 'bg-white/20 text-white' : 'border border-line-strong bg-paper text-ink-500',
    )}>{children}</kbd>
  );
}

function Shortcut({ keys, label }: { keys: string[]; label: string }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-ink-500">{label}</dt>
      <dd className="flex gap-1">{keys.map((k) => (
        <kbd key={k} dir="ltr" className="inline-grid h-5 min-w-5 place-items-center rounded-[5px] border border-line-strong bg-paper px-1 font-sans text-[10.5px] font-medium leading-none text-ink-500">{k}</kbd>
      ))}</dd>
    </div>
  );
}

function IconButton({ label, disabled, onClick, children }: { label: string; disabled?: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button type="button" aria-label={label} title={label} disabled={disabled} onClick={onClick}
      className="grid size-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-ink-100 hover:text-ink-950 disabled:pointer-events-none disabled:opacity-35 [&_svg]:size-4">
      {children}
    </button>
  );
}
