import { useEffect, useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Check, CheckCircle2, Copy, EyeOff, Flag, Lock, X } from 'lucide-react';
import { api } from '@/api';
import type { DuplicateStatus, ReportAction, ReportStatus, StaffDuplicate, StaffReport } from '@/api/modules/moderation';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { Banner, GUTTER, Prop } from '@/components/ui/Section';
import { Segmented } from '@/components/ui/Tabs';
import { FilterBar, SearchInput } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, Select, TextArea, errorFor } from '@/components/ui/Form';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Age, shortId } from './shared';
import { HoldBanner, ListingSummary, fmtSeconds, useHold } from './hold';

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Signals arrive as `{ images: 1, area: 0, price: 1, description: 0.72 }` (older payloads: a list of names). */
function signalEntries(signals: unknown): [string, number][] {
  if (Array.isArray(signals)) return signals.map((s) => [String(s), 1]);
  if (signals && typeof signals === 'object') return Object.entries(signals as Record<string, unknown>).map(([k, v]) => [k, Number(v) || 0]);
  return [];
}

function Signals({ signals }: { signals: unknown }) {
  const { t } = useTranslation();
  const hits = signalEntries(signals).filter(([, v]) => v > 0);
  if (hits.length === 0) return <span className="text-ink-400">—</span>;
  return (
    <span className="flex flex-wrap gap-1">
      {hits.map(([k, v]) => (
        <Badge key={k} tone="sky">{t(`moderation.review.duplicates.signal.${k}`, { defaultValue: k })}{v < 1 && <span className="num"> {Math.round(v * 100)}%</span>}</Badge>
      ))}
    </span>
  );
}

const pct = (score: string | number) => Math.round(Number(score) * 100);

function LockCell({ row }: { row: { read_only: boolean; status: string } }) {
  const { t } = useTranslation();
  if (row.status !== 'open' || !row.read_only) return null;
  return <span title={t('review.lockedByOther')} className="inline-flex items-center gap-1 text-xs text-amber-700"><Lock className="size-3.5" aria-hidden /><span className="hidden lg:inline">{t('review.lockedByOther')}</span></span>;
}

function Flash({ text }: { text: string | null }) {
  return <div role="status" aria-live="polite">{text && <Banner tone="green" compact icon={<CheckCircle2 />}>{text}</Banner>}</div>;
}

function useFlash() {
  const [text, setText] = useState<string | null>(null);
  useEffect(() => {
    if (!text) return;
    const id = setTimeout(() => setText(null), 5000);
    return () => clearTimeout(id);
  }, [text]);
  return [text, setText] as const;
}

/* ---------------------------------------------------------------- Duplicates (§20.7–20.8) */

/** GET /reviews/duplicates: candidates by status, most similar first. Opening one claims it (listings.reject). */
export function DuplicatesTable() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<DuplicateStatus>('open');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<StaffDuplicate | null>(null);
  const [flash, setFlash] = useFlash();
  const q = useQuery({
    queryKey: ['moderation', 'duplicates', status, page],
    queryFn: () => api.moderation.duplicates({ status, page }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  return (
    <div className="flex flex-1 flex-col">
      <Flash text={flash} />
      <FilterBar>
        <Segmented label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={(['open', 'confirmed', 'dismissed'] as const).map((s) => ({ value: s, label: t(`moderation.review.duplicates.statuses.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={setSelected} selected={selected?.id}
        empty={status === 'open' ? t('review.queueClear') : t('ui.noResults')} emptyIcon={<Copy />}
        columns={[
          { key: 'listing', header: t('moderation.review.duplicates.newer'), cell: (d) => <bdi className="num font-medium text-ink-950">{shortId(d.listing_id)}</bdi> },
          { key: 'similar', header: t('review.cols.similarTo'), cell: (d) => <bdi className="num text-ink-700">{shortId(d.similar_listing_id)}</bdi> },
          { key: 'score', header: t('review.cols.similarity'), cell: (d) => <Badge tone={pct(d.score) >= 90 ? 'red' : 'amber'}><span className="num">{pct(d.score)}%</span></Badge> },
          { key: 'signals', header: t('moderation.review.duplicates.signals'), className: 'hidden md:table-cell', cell: (d) => <Signals signals={d.signals} /> },
          {
            key: 'when', header: status === 'open' ? t('review.cols.waiting') : t('ui.updatedAt'), className: 'hidden sm:table-cell',
            cell: (d) => status === 'open' ? <Age iso={d.created_at} /> : <span className="num text-xs text-ink-500">{d.decided_at ? fmtDateTime(d.decided_at) : '—'}</span>,
          },
          { key: 'lock', header: <span className="sr-only">{t('ui.status')}</span>, cell: (d) => <LockCell row={d} /> },
        ]} />
      <DuplicateDialog candidate={selected} onClose={() => setSelected(null)} onDecided={(text) => { setSelected(null); setFlash(text); }} />
    </div>
  );
}

function DuplicateDialog({ candidate, onClose, onDecided }: { candidate: StaffDuplicate | null; onClose: () => void; onDecided: (text: string) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canDecide = can(usePermissions(), 'listings.reject');
  const open = candidate?.status === 'open';
  const hold = useHold('duplicate', candidate?.id, open && canDecide && !candidate?.read_only,
    api.moderation.claimDuplicate, api.moderation.releaseDuplicate);
  const claim = hold.data ?? candidate;

  const decide = useMutation({
    mutationFn: (decision: 'confirmed' | 'dismissed') => api.moderation.decideDuplicate(candidate!.id, decision),
    onSuccess: (_, decision) => {
      hold.done();
      void qc.invalidateQueries({ queryKey: ['moderation', 'duplicates'] });
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['listings'] });
      onDecided(t(`moderation.review.duplicates.decided.${decision}`));
    },
  });
  useEffect(() => { decide.reset(); }, [candidate?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const blocked = hold.locked || (!!candidate?.read_only && !hold.held);
  return (
    <Dialog open={!!candidate} onClose={onClose} size="xl" title={t('moderation.review.duplicates.title')}
      description={candidate ? `${t('moderation.review.duplicates.score')}: ${pct(candidate.score)}%` : undefined}
      footer={candidate && open && canDecide && !blocked ? (
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" loading={decide.isPending && decide.variables === 'dismissed'} disabled={decide.isPending} onClick={() => decide.mutate('dismissed')}>
            <X />{t('moderation.review.duplicates.dismiss')}
          </Button>
          <Button size="sm" variant="danger" loading={decide.isPending && decide.variables === 'confirmed'} disabled={decide.isPending} onClick={() => decide.mutate('confirmed')}>
            <EyeOff />{t('moderation.review.duplicates.confirm')}
          </Button>
        </>
      ) : undefined}>
      {candidate && (
        <div className="-mx-6 space-y-4">
          {open && canDecide && <HoldBanner hold={hold} claim={claim} />}
          {open && !canDecide && <Banner tone="sky" compact icon={<Lock />}>{t('moderation.review.duplicates.viewOnly')}</Banner>}
          {!open && <Banner tone="sky" compact icon={<Lock />}>{t(`moderation.review.duplicates.statuses.${candidate.status}`)} · {candidate.decided_at ? t('moderation.review.decidedAt', { date: fmtDateTime(candidate.decided_at) }) : ''}</Banner>}
          <div className={cn('grid gap-3 md:grid-cols-2', GUTTER)}>
            <ListingSummary id={candidate.listing_id} label={t('moderation.review.duplicates.newer')} />
            <ListingSummary id={candidate.similar_listing_id} label={t('moderation.review.duplicates.existing')} />
          </div>
          <dl className={GUTTER}>
            <Prop label={t('moderation.review.duplicates.score')}><Badge tone={pct(candidate.score) >= 90 ? 'red' : 'amber'}><span className="num">{pct(candidate.score)}%</span></Badge></Prop>
            <Prop label={t('moderation.review.duplicates.signals')}>
              <span className="flex flex-col items-end gap-1">
                {signalEntries(candidate.signals).map(([k, v]) => (
                  <span key={k} className="flex items-center gap-2 text-[13px]">
                    {t(`moderation.review.duplicates.signal.${k}`, { defaultValue: k })}
                    <span className={cn('num font-medium', v > 0 ? 'text-green-700' : 'text-ink-400')}>{v === 0 || v === 1 ? (v ? '✓' : '—') : `${Math.round(v * 100)}%`}</span>
                  </span>
                ))}
              </span>
            </Prop>
            <Prop label={t('review.cols.submittedAt')}><span className="num">{fmtDateTime(candidate.created_at)}</span></Prop>
            {candidate.review_seconds !== null && candidate.review_seconds !== undefined && (
              <Prop label={t('moderation.review.reviewTime')}><span className="num">{fmtSeconds(candidate.review_seconds)}</span></Prop>
            )}
          </dl>
          {open && canDecide && !blocked && (
            <ul className={cn('space-y-1 text-xs text-ink-500', GUTTER)}>
              <li><b className="text-ink-700">{t('moderation.review.duplicates.confirm')}:</b> {t('moderation.review.duplicates.confirmHint')}</li>
              <li><b className="text-ink-700">{t('moderation.review.duplicates.dismiss')}:</b> {t('moderation.review.duplicates.dismissHint')}</li>
            </ul>
          )}
          <FormError error={decide.error} className={GUTTER} />
        </div>
      )}
    </Dialog>
  );
}

/* ---------------------------------------------------------------- Reports (§20.9–20.10) */

/** GET /reviews/reports: by status, optionally one listing, oldest first. The reporter is never shown. */
export function ReportsTable() {
  const { t } = useTranslation();
  const [status, setStatus] = useState<ReportStatus>('open');
  const [listingId, setListingId] = useState('');
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<StaffReport | null>(null);
  const [flash, setFlash] = useFlash();
  const listing = UUID.test(listingId.trim()) ? listingId.trim() : undefined;
  const q = useQuery({
    queryKey: ['moderation', 'reports', status, listing, page],
    queryFn: () => api.moderation.reports({ status, listing_id: listing, page }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  return (
    <div className="flex flex-1 flex-col">
      <Flash text={flash} />
      <FilterBar>
        <Segmented label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={(['open', 'resolved'] as const).map((s) => ({ value: s, label: t(`moderation.review.reports.statuses.${s}`) }))} />
        <SearchInput value={listingId} onChange={(v) => { setListingId(v); setPage(1); }} placeholder={t('moderation.review.reports.listingFilter')} className="sm:w-80" />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={setSelected} selected={selected?.id}
        empty={status === 'open' && !listing ? t('review.queueClear') : t('ui.noResults')} emptyIcon={<Flag />}
        columns={[
          {
            key: 'reason', header: t('review.cols.reason'), cell: (r) => (
              <div className="min-w-0">
                <div className="font-medium text-ink-950">{t(`review.reportReasons.${r.reason}`, { defaultValue: r.reason })}</div>
                {r.description && <p className="mt-0.5 line-clamp-2 max-w-md text-xs text-ink-500">{r.description}</p>}
              </div>
            ),
          },
          { key: 'listing', header: t('review.cols.listing'), cell: (r) => <bdi className="num text-ink-700">{shortId(r.listing_id)}</bdi> },
          {
            key: 'state', header: status === 'open' ? t('review.cols.waiting') : t('moderation.review.reports.resolution'),
            cell: (r) => r.status === 'open' ? <Age iso={r.created_at} />
              : <Badge tone={r.resolution === 'listing_hidden' ? 'red' : 'neutral'}>{r.resolution ? t(`moderation.review.reports.actions.${r.resolution}`) : '—'}</Badge>,
          },
          { key: 'lock', header: <span className="sr-only">{t('ui.status')}</span>, cell: (r) => <LockCell row={r} /> },
        ]} />
      <ReportDialog report={selected} onClose={() => setSelected(null)} onResolved={(text) => { setSelected(null); setFlash(text); }} />
    </div>
  );
}

function ReportDialog({ report, onClose, onResolved }: { report: StaffReport | null; onClose: () => void; onResolved: (text: string) => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const open = report?.status === 'open';
  const hold = useHold('report', report?.id, open && !report?.read_only, api.moderation.claimReport, api.moderation.releaseReport);
  const claim = hold.data ?? report;
  const [action, setAction] = useState<ReportAction>('dismissed');
  const [note, setNote] = useState('');
  useEffect(() => { setAction('dismissed'); setNote(''); }, [report?.id]);

  const siblings = useQuery({
    queryKey: ['moderation', 'reports', 'open', report?.listing_id, 'siblings'],
    queryFn: () => api.moderation.reports({ status: 'open', listing_id: report!.listing_id, per_page: 100 }),
    enabled: open,
  });

  const resolve = useMutation({
    mutationFn: () => api.moderation.resolveReport(report!.id, { action, note: note.trim() }),
    onSuccess: (r) => {
      hold.done();
      void qc.invalidateQueries({ queryKey: ['moderation', 'reports'] });
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['listings'] });
      onResolved(`${t('moderation.review.reports.resolved', { n: fmtNumber(r.resolved_reports) })} · ${t(`moderation.review.reports.actions.${r.action}`)}`);
    },
  });
  useEffect(() => { resolve.reset(); }, [report?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const blocked = hold.locked || (!!report?.read_only && !hold.held);
  const others = siblings.data?.data ?? [];
  return (
    <Dialog open={!!report} onClose={onClose} size="lg" title={t('moderation.review.reports.title')} description={t('moderation.review.reports.reporterHidden')}
      footer={report && open && !blocked ? (
        <>
          <Button size="sm" variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button size="sm" variant={action === 'listing_hidden' ? 'danger' : 'primary'} loading={resolve.isPending}
            disabled={note.trim().length < 3} onClick={() => resolve.mutate()}>
            <Check />{t('moderation.review.reports.resolve')}
          </Button>
        </>
      ) : undefined}>
      {report && (
        <div className="-mx-6 space-y-4">
          {open && <HoldBanner hold={hold} claim={claim} />}
          {!open && (
            <Banner tone="sky" compact icon={<Lock />}>
              {report.resolution ? t(`moderation.review.reports.actions.${report.resolution}`) : t('moderation.review.reports.statuses.resolved')}
              {report.resolved_at && <> · {t('moderation.review.reports.resolvedAt', { date: fmtDateTime(report.resolved_at) })}</>}
            </Banner>
          )}
          <div className={GUTTER}><ListingSummary id={report.listing_id} label={t('review.cols.listing')} /></div>
          <dl className={GUTTER}>
            <Prop label={t('review.cols.reason')}>{t(`review.reportReasons.${report.reason}`, { defaultValue: report.reason })}</Prop>
            {report.description && <Prop label={t('ui.details')}><span className="whitespace-pre-line">{report.description}</span></Prop>}
            <Prop label={t('review.cols.submittedAt')}><span className="num">{fmtDateTime(report.created_at)}</span></Prop>
            {report.resolution_note && <Prop label={t('moderation.review.reports.note')}>{report.resolution_note}</Prop>}
            {report.review_seconds !== null && report.review_seconds !== undefined && (
              <Prop label={t('moderation.review.reviewTime')}><span className="num">{fmtSeconds(report.review_seconds)}</span></Prop>
            )}
          </dl>
          {open && others.length > 1 && (
            <div className={GUTTER}>
              <p className="mb-2 text-xs font-medium text-ink-500">{t('moderation.review.reports.others')} ({fmtNumber(others.length)})</p>
              <ul className="divide-y divide-line rounded-xl border border-line">
                {others.map((o) => (
                  <li key={o.id} className="flex items-start justify-between gap-3 px-3 py-2 text-[13px]">
                    <span className="min-w-0">
                      <span className="font-medium text-ink-900">{t(`review.reportReasons.${o.reason}`, { defaultValue: o.reason })}</span>
                      {o.description && <span className="block truncate text-xs text-ink-500">{o.description}</span>}
                    </span>
                    <Age iso={o.created_at} className="text-xs" />
                  </li>
                ))}
              </ul>
            </div>
          )}
          {open && !blocked && (
            <div className={cn('space-y-3', GUTTER)}>
              <p className="text-xs text-ink-500">{t('moderation.review.reports.resolveHint')}</p>
              <Field label={t('moderation.review.reports.action')} error={errorFor(resolve.error, 'action')}>
                <Select value={action} onChange={(e) => setAction(e.target.value as ReportAction)}>
                  <option value="dismissed">{t('moderation.review.reports.actions.dismissed')}</option>
                  <option value="listing_hidden">{t('moderation.review.reports.actions.listing_hidden')}</option>
                </Select>
              </Field>
              <Field label={t('moderation.review.reports.note')} hint={t('moderation.review.reports.noteHint')} error={errorFor(resolve.error, 'note')}>
                <TextArea maxLength={1000} value={note} onChange={(e) => setNote(e.target.value)} />
              </Field>
              <FormError error={resolve.error} except={['action', 'note']} />
            </div>
          )}
        </div>
      )}
    </Dialog>
  );
}
