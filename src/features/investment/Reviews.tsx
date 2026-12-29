import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, Check, Lock, LockOpen, MessageSquareWarning, TrendingUp, X } from 'lucide-react';
import { api } from '@/api';
import { ApiError } from '@/api/errors';
import { REVIEW_SUBJECTS, type Decision, type InvestmentReview, type ReviewTaskDetail } from '@/api/modules/investments';
import { useCurrentUser } from '@/features/auth/sessionStore';
import { useStaffDirectory } from '@/features/lookups';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ActionBar, Banner } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtDateTime } from '@/lib/format';
import { InvestmentBadge, InvestmentTabs, useEnumLabel } from './investmentUi';
import { OpportunityView, ProjectView } from './SubjectViews';

/** Updates (progress, completion) are approved or rejected only (§30.21). */
const UPDATE_SUBJECTS = ['progress_update', 'opportunity_completion_update'];
const claimTime = (iso: string | null | undefined) => (iso ? fmtDateTime(iso) : '—');

/** §30.17: open tasks oldest first, or decided ones. */
export function ReviewQueue() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = useEnumLabel();
  const me = useCurrentUser();
  const staff = useStaffDirectory();
  const [page, setPage] = useState(1);
  const [subject, setSubject] = useState('');
  const [status, setStatus] = useState<'open' | 'decided'>('open');
  const q = useQuery({
    queryKey: ['investments', 'reviews', { page, subject, status }],
    queryFn: () => api.investments.reviews({ page, subject_type: subject || undefined, status }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.reviews')} subtitle={t('investments.reviewSubtitle')} tabs={<InvestmentTabs />} />
      <FilterBar>
        <FilterSelect label={t('investments.cols.subject')} value={subject} onChange={(v) => { setSubject(v); setPage(1); }}
          options={REVIEW_SUBJECTS.map((s) => ({ value: s, label: label('subject', s) }))} />
        <FilterSelect label={t('ui.status')} value={status === 'decided' ? 'decided' : ''} allLabel={label('status', 'open')}
          onChange={(v) => { setStatus(v === 'decided' ? 'decided' : 'open'); setPage(1); }}
          options={[{ value: 'decided', label: label('status', 'decided') }]} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/investment/reviews/${r.id}`)}
        empty={status === 'open' ? t('investments.reviewEmpty') : t('ui.noResults')}
        columns={[
          { key: 'sub', header: t('investments.cols.subject'), cell: (r) => label('subject', r.subject_type) },
          { key: 'ver', header: t('investments.fields.submissionVersion'), cell: (r) => <span className="num">{r.submission_version ?? '—'}</span> },
          { key: 'at', header: t('investments.cols.submitted'), cell: (r) => fmtDateTime(r.submitted_at) },
          {
            key: 'claim', header: t('investments.cols.claim'), cell: (r) => r.claimed_by
              ? <span className="inline-flex items-center gap-1 text-xs"><Lock className="size-3.5" />{r.claimed_by === me?.id ? t('investments.claimedByYou', { time: claimTime(r.claim_expires_at) }) : staff.name(r.claimed_by) ?? t('investments.claimedByOther', { time: claimTime(r.claim_expires_at) })}</span>
              : '—',
          },
          status === 'decided'
            ? { key: 'dec', header: t('investments.cols.decision'), cell: (r) => (r.decision ? label('decision', r.decision) : '—') }
            : { key: 'status', header: t('ui.status'), cell: (r) => <InvestmentBadge status={r.status} /> },
        ]} />
    </>
  );
}

/**
 * §30.18–30.21: the submitted subject, then claim (15 minutes, token kept in memory only),
 * release, and approve / reject / request changes. The claim is released on leaving the page.
 */
export function ReviewTaskPage({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const label = useEnumLabel();
  const me = useCurrentUser();
  const staff = useStaffDirectory();
  const [token, setToken] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [decision, setDecision] = useState<Decision | null>(null);
  const tokenRef = useRef<string | null>(null);
  tokenRef.current = token;

  const key = ['investments', 'reviews', 'task', id];
  const q = useQuery({ queryKey: key, queryFn: () => api.investments.review(id) });
  const setTask = (task: InvestmentReview) => qc.setQueryData<ReviewTaskDetail>(key, (d) => (d ? { ...d, task } : d));
  const dropToken = () => { setToken(null); setExpiresAt(null); };

  const claim = useMutation({
    mutationFn: () => api.investments.claimReview(id),
    onSuccess: (r) => { setToken(r.claim_token); setExpiresAt(r.claim_expires_at); setTask(r.task); },
    onError: () => { void q.refetch(); },
  });
  const release = useMutation({
    mutationFn: () => api.investments.releaseReview(id),
    onSuccess: (task) => { dropToken(); setTask(task); void qc.invalidateQueries({ queryKey: ['investments', 'reviews'] }); },
  });
  const decide = useMutation({
    mutationFn: (reason?: string) => api.investments.decideReview(id, { decision: decision!, claim_token: token!, reason: reason ?? null }),
    onSuccess: () => {
      dropToken();
      setDecision(null);
      void qc.invalidateQueries({ queryKey: ['investments'] });
      navigate('/investment/reviews');
    },
    onError: (e) => {
      if (e instanceof ApiError && (e.code === 'REVIEW_CLAIM_REQUIRED' || e.code === 'REVIEW_ALREADY_DECIDED')) {
        dropToken();
        void q.refetch();
      }
    },
  });

  /** Leaving the page releases the claim so another reviewer can take the task. */
  useEffect(() => () => {
    if (tokenRef.current) void api.investments.releaseReview(id).catch(() => undefined);
  }, [id]);

  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const { task, project, opportunity } = q.data;
  const open = task.status === 'open';
  const mine = !!token && open;
  const lockedByOther = open && !!task.claimed_by && task.claimed_by !== me?.id;
  const isUpdate = UPDATE_SUBJECTS.includes(task.subject_type);
  const title = project?.name ?? opportunity?.title ?? label('subject', task.subject_type);
  const actionError = claim.error ?? release.error;

  return (
    <>
      <PageHeader title={title} subtitle={`${label('subject', task.subject_type)} · ${t('investments.submissionN', { n: task.submission_version ?? 1 })} · ${fmtDateTime(task.submitted_at)}`}
        meta={<InvestmentBadge status={task.status} />}
        actions={
          <>
            <Link to="/investment/reviews" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-ink-700 hover:bg-ink-100">
              <ArrowRight className="size-3.5 ltr:rotate-180" aria-hidden />{t('common.back')}
            </Link>
            {open && !mine && (
              <Button size="sm" variant="primary" loading={claim.isPending} disabled={lockedByOther} onClick={() => claim.mutate()}>
                <Lock />{t('investments.claim')}
              </Button>
            )}
            {mine && (
              <>
                <Button size="sm" loading={claim.isPending} onClick={() => claim.mutate()}>{t('investments.extendClaim')}</Button>
                <Button size="sm" variant="ghost" loading={release.isPending} onClick={() => release.mutate()}><LockOpen />{t('investments.release')}</Button>
              </>
            )}
          </>
        } />

      {actionError && <Banner tone="red" icon={<X />} compact>{actionError instanceof Error ? actionError.message : String(actionError)}</Banner>}
      {lockedByOther && !mine && (
        <Banner tone="amber" icon={<Lock />} compact>
          {t('investments.lockedBy', { name: staff.name(task.claimed_by) ?? t('investments.anotherReviewer'), time: task.claim_expires_at ? fmtDateTime(task.claim_expires_at) : '—' })}
        </Banner>
      )}
      {mine && expiresAt && <Banner tone="sky" icon={<Lock />} compact>{t('investments.claimedByYou', { time: fmtDateTime(expiresAt) })}</Banner>}
      {open && !mine && !lockedByOther && <Banner tone="brand" icon={<Lock />} compact>{t('investments.claimFirst')}</Banner>}
      {!open && (
        <Banner tone="green" icon={<Check />} compact>
          {t('investments.decidedAs', { decision: label('decision', task.decision ?? ''), time: task.decided_at ? fmtDateTime(task.decided_at) : '—' })}
          {task.decision_reason && <span className="block font-normal">{t('investments.decisionReasonLabel')}: {task.decision_reason}</span>}
        </Banner>
      )}

      {project && <ProjectView project={project} highlightUpdateId={q.data.progress_update_id} />}
      {opportunity && <OpportunityView opportunity={opportunity} highlightUpdateId={q.data.completion_update_id} />}

      {open && (
        <ActionBar>
          <Button size="sm" variant="primary" disabled={!mine} onClick={() => { decide.reset(); setDecision('approve'); }}><Check />{t('investments.decision.approve')}</Button>
          {!isUpdate && (
            <Button size="sm" disabled={!mine} onClick={() => { decide.reset(); setDecision('request_changes'); }}>
              <MessageSquareWarning />{t('investments.decision.request_changes')}
            </Button>
          )}
          <Button size="sm" variant="danger" disabled={!mine} onClick={() => { decide.reset(); setDecision('reject'); }}><X />{t('investments.decision.reject')}</Button>
        </ActionBar>
      )}

      <ConfirmDialog open={decision === 'approve'} onClose={() => setDecision(null)} title={t('investments.approveTitle')}
        description={isUpdate ? t('investments.approveUpdateHint') : t('investments.approveHint')} confirmLabel={t('investments.decision.approve')}
        loading={decide.isPending} error={decide.error} onConfirm={() => decide.mutate(undefined)} />
      <ReasonDialog open={decision === 'reject' || decision === 'request_changes'} onClose={() => setDecision(null)}
        title={decision === 'reject' ? t('investments.rejectTitle') : t('investments.changesTitle')}
        hint={t('investments.reasonHint')} minLength={3} danger={decision === 'reject'}
        confirmLabel={decision === 'reject' ? t('investments.decision.reject') : t('investments.decision.request_changes')}
        loading={decide.isPending} error={decide.error} onConfirm={({ reason }) => decide.mutate(reason)} />
    </>
  );
}
