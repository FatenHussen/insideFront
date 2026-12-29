import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowLeft, Building2, Check, CheckCircle2, ChevronLeft, FileText, FileWarning, History, Lock, Pencil, X } from 'lucide-react';
import { api } from '@/api';
import { errorMessage } from '@/api/errors';
import type { ClaimState, VerificationWithClaim } from '@/api/modules/moderation';
import type { OfficeVerificationDetail, VerificationDecisionValue, VerificationStatus } from '@/domain/types';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { ActionBar, Banner, CELL, FitPage, GUTTER, PaneFill, PaneToolbar, Prop, SectionHeader } from '@/components/ui/Section';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Empty, ErrorState, Loading, SkeletonList } from '@/components/ui/States';
import { ReasonDialog } from '@/components/domain/ReasonDialog';
import { Dialog, Field } from '@/components/ui/Dialog';
import { FormError, TextInput, errorFor } from '@/components/ui/Form';
import { OfficeImage } from '@/components/domain/OfficeImage';
import { fmtBytes, fmtDateTime, fmtNumber, localName } from '@/lib/format';
import { cn } from '@/lib/cn';
import { Age, DecidedBanner, useDecidedFlash, type Decided } from './shared';
import { HoldBanner, useHold } from './hold';

const STATUS_TONE: Record<VerificationStatus, Tone> = { pending: 'amber', approved: 'green', rejected: 'red', changes_requested: 'sky' };

/** GET /organizations/verifications: pending office verification requests, oldest first. */
export function VerificationsTable() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const flash = useDecidedFlash();
  const list = useQuery({ queryKey: ['review', 'offices'], queryFn: () => api.organizations.verifications(), refetchInterval: 60_000 });
  const items = list.data?.data ?? [];

  return (
    <div className="flex flex-1 flex-col">
      <DecidedBanner flash={flash} />
      {list.isPending ? <SkeletonList rows={5} /> : list.isError ? <ErrorState error={list.error} onRetry={() => list.refetch()} /> :
        items.length === 0 ? (
          <PaneFill className="min-h-[420px]"><Empty icon={<CheckCircle2 />} message={t('review.queueClear')} description={t('review.queueClearHint')} /></PaneFill>
        ) : (
          <>
            <PaneToolbar><span className="num font-medium text-ink-700">{t('review.inQueue', { n: list.data.meta.total })}</span></PaneToolbar>
            <div className="overflow-x-auto">
              <table className="w-full text-[13.5px]">
                <thead className="border-b border-line text-[11.5px] text-ink-500">
                  <tr>
                    <th className={cn(CELL, 'py-2.5 text-start font-medium')}>{t('review.cols.office')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-start font-medium md:table-cell')}>{t('review.cols.submittedAt')}</th>
                    <th className={cn(CELL, 'hidden py-2.5 text-end font-medium sm:table-cell')}>{t('review.cols.waiting')}</th>
                    <th className={cn(CELL, 'w-10 py-2.5')}><span className="sr-only">{t('common.open')}</span></th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line border-b border-line">
                  {items.map((item) => {
                    const href = `/review/offices/${item.id}`;
                    const locked = (item as VerificationWithClaim).read_only === true;
                    return (
                      <tr key={item.id} onClick={() => navigate(href)} className={cn('group cursor-pointer transition-colors hover:bg-ink-100/40', locked && 'text-ink-500')}>
                        <td className={cn(CELL, 'py-3.5')}>
                          <Link to={href} onClick={(e) => e.stopPropagation()} className="font-medium text-ink-950 group-hover:underline group-hover:decoration-ink-300 group-hover:underline-offset-4">
                            {item.organization.commercial_name}
                          </Link>
                          <div className="mt-0.5 flex items-center gap-2 text-xs text-ink-500">
                            <span className="num">{t('review.submission', { n: item.submission_version })}</span>
                            <Age iso={item.submitted_at} className="sm:hidden" />
                          </div>
                        </td>
                        <td className={cn(CELL, 'num hidden py-3.5 text-ink-700 md:table-cell')}>{fmtDateTime(item.submitted_at)}</td>
                        <td className={cn(CELL, 'hidden py-3.5 text-end text-xs sm:table-cell')}><Age iso={item.submitted_at} /></td>
                        <td className={cn(CELL, 'py-3.5 text-end')}>
                          {locked ? (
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

/**
 * GET /organizations/verifications/{id} and its decision (approved / rejected / changes_requested).
 * Opening a pending request claims it for 15 minutes (renewed while open) and leaving releases it
 * (§11.4.1); someone else's hold makes the page read-only. Approving an office that has no
 * commercial registration number yet asks for it (§11.6).
 */
export function VerificationDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const [dialog, setDialog] = useState<null | 'rejected' | 'changes_requested' | 'approved'>(null);
  const [crn, setCrn] = useState('');

  const detail = useQuery({ queryKey: ['offices', id], queryFn: () => api.organizations.verification(id) });
  const pending = detail.data?.verification.status === 'pending';
  const canApprove = can(permissions, 'organizations.approve');
  const canReject = can(permissions, 'organizations.reject');
  const hold = useHold('verification', id, pending && (canApprove || canReject),
    api.moderation.claimVerification, api.moderation.releaseVerification);
  const claim: Partial<ClaimState> | undefined = hold.data ?? (detail.data?.verification as Partial<ClaimState> | undefined);
  const needsCrn = detail.data?.organization.has_commercial_registration_number === false;

  const decide = useMutation({
    mutationFn: ({ decision, reason, crn: number }: { decision: VerificationDecisionValue; reason?: string; crn?: string }) =>
      api.moderation.decideVerification(id, { decision, reason, commercial_registration_number: number }),
    onSuccess: (_, { decision }) => {
      hold.done();
      void qc.invalidateQueries({ queryKey: ['review'] });
      void qc.invalidateQueries({ queryKey: ['offices'] });
      void qc.invalidateQueries({ queryKey: ['audit'] });
      setDialog(null);
      setCrn('');
      const flash: Decided = { labelKey: `review.officeDecided.${decision}`, reference: detail.data?.organization.commercial_name ?? '', advanced: false };
      navigate('/review/offices', { state: { decided: flash } });
    },
  });

  const approve = () => {
    if (needsCrn) { decide.reset(); setDialog('approved'); } else decide.mutate({ decision: 'approved' });
  };
  const submitCrn = () => { if (crn.trim().length >= 2) decide.mutate({ decision: 'approved', crn: crn.trim() }); };

  return (
    <FitPage className="animate-fade-in">
      <div className={cn('flex h-12 shrink-0 items-center border-b border-line bg-surface', GUTTER)}>
        <Link to="/review/offices" className="inline-flex min-w-0 items-center gap-2 text-[13px] font-medium text-ink-500 transition-colors hover:text-ink-950">
          <ArrowLeft className="size-4 shrink-0 rtl:-scale-x-100" aria-hidden />
          <span className="truncate">{t('review.backTo', { queue: t('review.queues.offices') })}</span>
        </Link>
      </div>

      <div className="flex min-h-0 flex-1 flex-col lg:overflow-y-auto">
        {detail.isPending ? <PaneFill className="min-h-[420px]"><Loading /></PaneFill>
          : detail.isError ? <PaneFill className="min-h-[420px]"><ErrorState error={detail.error} onRetry={() => detail.refetch()} /></PaneFill>
          : (
            <>
              {pending && (canApprove || canReject) && <HoldBanner hold={hold} claim={claim} />}
              <OfficeReview detail={detail.data} />
            </>
          )}
      </div>

      {pending && hold.held && (canApprove || canReject) && (
        <ActionBar>
          <div className="me-auto min-w-0 text-[13px]">
            {decide.isError && !dialog && (
              <span role="alert" className="inline-flex items-center gap-2 text-red-700"><AlertTriangle className="size-4 shrink-0" />{errorMessage(decide.error)}</span>
            )}
          </div>
          {canReject && <Button variant="danger" onClick={() => setDialog('rejected')}><X />{t('review.reject')}</Button>}
          {canReject && <Button onClick={() => setDialog('changes_requested')}><Pencil />{t('review.requestChanges')}</Button>}
          {canApprove && (
            <Button variant="primary" title={t('moderation.verification.approveHint')} loading={decide.isPending && !dialog} onClick={approve}>
              <Check />{t('review.approveOffice')}
            </Button>
          )}
        </ActionBar>
      )}

      <Dialog open={dialog === 'approved'} onClose={() => setDialog(null)} title={t('moderation.verification.crTitle')}
        description={detail.data?.organization.commercial_name}
        footer={(
          <>
            <Button size="sm" variant="ghost" onClick={() => setDialog(null)}>{t('common.cancel')}</Button>
            <Button size="sm" variant="primary" loading={decide.isPending} disabled={crn.trim().length < 2} onClick={submitCrn}>
              <Check />{t('review.approveOffice')}
            </Button>
          </>
        )}>
        <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); submitCrn(); }}>
          <p className="text-[13px] text-amber-800">{t('review.crMissing')}</p>
          <Field label={t('moderation.verification.crLabel')} hint={t('moderation.verification.crHint')} error={errorFor(decide.error, 'commercial_registration_number')}>
            <TextInput dir="ltr" autoComplete="off" spellCheck={false} maxLength={200} value={crn} onChange={(e) => setCrn(e.target.value)} />
          </Field>
          <p className="text-xs text-ink-500">{t('moderation.verification.approveHint')}</p>
          <FormError error={decide.error} except={['commercial_registration_number']} />
          <button type="submit" hidden />
        </form>
      </Dialog>

      <ReasonDialog
        open={dialog === 'rejected' || dialog === 'changes_requested'}
        title={dialog === 'rejected' ? t('review.rejectOfficeTitle') : t('review.changesOfficeTitle')}
        hint={t('review.officeReasonHint')}
        confirmLabel={dialog === 'rejected' ? t('review.reject') : t('review.requestChanges')}
        danger={dialog === 'rejected'}
        loading={decide.isPending}
        error={decide.error}
        minLength={3}
        onClose={() => setDialog(null)}
        onConfirm={({ reason }) => decide.mutate({ decision: dialog as 'rejected' | 'changes_requested', reason })}
      />
    </FitPage>
  );
}

function OfficeReview({ detail }: { detail: OfficeVerificationDetail }) {
  const { t } = useTranslation();
  const { verification: v, organization: org, documents } = detail;
  const current = documents.filter((d) => d.is_current);
  const decision = v.decision;

  return (
    <>
      {decision && (
        <Banner tone={decision.decision === 'approved' ? 'green' : decision.decision === 'rejected' ? 'red' : 'sky'} icon={<History />}>
          {t(`review.verificationStatus.${decision.decision}`)} · <span className="num">{fmtDateTime(decision.decided_at)}</span>
          {decision.reason && <span className="font-normal"> — {decision.reason}</span>}
        </Banner>
      )}
      {org.has_commercial_registration_number === false && <Banner tone="amber" icon={<FileWarning />}>{t('review.crMissing')}</Banner>}

      <header className={cn('flex flex-wrap items-end justify-between gap-x-10 gap-y-5 border-b border-line py-7', GUTTER)}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <bdi className="num text-xs font-medium text-ink-500">{org.slug}</bdi>
            <Badge tone={STATUS_TONE[v.status]}>{t(`review.verificationStatus.${v.status}`)}</Badge>
          </div>
          <h1 className="mt-2.5 flex items-center gap-2 text-[22px] font-semibold leading-snug tracking-tight text-ink-950 sm:text-2xl">
            <Building2 className="size-5 shrink-0 text-ink-400" aria-hidden />{org.commercial_name}
          </h1>
          <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[13px] text-ink-500">
            <span className="num">{t('review.submission', { n: v.submission_version })}</span>
            <Age iso={v.submitted_at} />
          </div>
        </div>
      </header>

      <div className="grid flex-1 gap-px bg-line lg:grid-cols-[minmax(0,1fr)_minmax(300px,420px)] [&>*]:bg-surface">
        <section className="min-w-0">
          <SectionHeader icon={<Building2 />} title={t('review.officeProfile')} />
          {/* Cover with the logo over its corner, as the office page shows them; the reviewer judges both. */}
          <div className={cn('pb-4', GUTTER)}>
            <div className="relative mb-8">
              <OfficeImage kind="cover" url={org.cover_url} version={org.profile_version} name={org.commercial_name}
                className="aspect-[3/1] w-full rounded-xl border border-line" />
              <OfficeImage kind="logo" url={org.logo_url} version={org.profile_version} name={org.commercial_name}
                className="absolute -bottom-6 start-4 size-16 rounded-xl border border-line shadow-[var(--shadow-card)] ring-4 ring-surface" />
            </div>
          </div>
          {org.description && <p className={cn('whitespace-pre-line pb-4 text-[13.5px] leading-relaxed text-ink-800', GUTTER)}>{org.description}</p>}
          <dl className={cn('pb-3', GUTTER)}>
            {org.address && <Prop label={t('review.officeAddress')}>{org.address}</Prop>}
            <Prop label={t('review.officeRegion')}>
              {org.region
                ? <>{localName(org.region)}{org.region.governorate && <span className="text-ink-500">{t('common.comma')}{localName(org.region.governorate)}</span>}</>
                : <span className="text-ink-400">{t('review.notProvided')}</span>}
            </Prop>
            {org.contact_numbers.length > 0 && (
              <Prop label={t('review.officePhones')}>
                <span className="flex flex-col items-end gap-0.5">{org.contact_numbers.map((n) => <bdi key={n} dir="ltr" className="num">{n}</bdi>)}</span>
              </Prop>
            )}
            <Prop label={t('review.officeWhatsapp')}>
              {org.whatsapp_number
                ? <bdi dir="ltr" className="num">{org.whatsapp_number}</bdi>
                : <span className="text-ink-400">{t('review.notProvided')}</span>}
            </Prop>
            <Prop label={t('review.officeCr')}>
              <span title={org.has_commercial_registration_number ? t('review.crHidden') : undefined}>
                <Badge tone={org.has_commercial_registration_number ? 'green' : 'amber'} dot>
                  {t(org.has_commercial_registration_number ? 'review.crProvided' : 'review.notProvided')}
                </Badge>
              </span>
            </Prop>
            <Prop label={t('review.officeAccount')}>{t(`review.accountStatus.${org.account_status}`, { defaultValue: org.account_status })}</Prop>
            <Prop label={t('review.profileVersion')}><span className="num">{fmtNumber(v.profile_version)}</span></Prop>
            <Prop label={t('review.submittedAt')}><span className="num">{fmtDateTime(v.submitted_at)}</span></Prop>
            <Prop label={t('review.officeCreated')}><span className="num">{fmtDateTime(org.created_at)}</span></Prop>
          </dl>
        </section>

        <aside className="min-w-0">
          <SectionHeader icon={<FileText />} title={t('review.documents')} aside={<Badge>{fmtNumber(current.length)}</Badge>} />
          {current.length === 0 ? (
            <p className={cn('pb-5 text-[13px] text-ink-500', GUTTER)}>{t('review.noDocuments')}</p>
          ) : (
            <ul className={cn('pb-3', GUTTER)}>
              {current.map((d) => (
                <li key={d.id} className="flex items-start gap-3 border-t border-line py-3">
                  <FileText className="mt-0.5 size-4 shrink-0 text-ink-400" aria-hidden />
                  <div className="min-w-0 flex-1">
                    <p className="text-[13.5px] font-medium text-ink-950">{t(`review.documentTypes.${d.document_type}`, { defaultValue: d.document_type })}</p>
                    <p className="mt-0.5 truncate text-xs text-ink-500" title={d.original_name}><bdi>{d.original_name}</bdi></p>
                  </div>
                  <div className="num shrink-0 text-end text-xs text-ink-500">
                    <div>{fmtBytes(d.size_bytes)}</div>
                    <div>v{d.version}</div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </aside>
      </div>
    </>
  );
}
