import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, FileText } from 'lucide-react';
import { api } from '@/api';
import { errorMessage } from '@/api/errors';
import type { VerificationDecisionValue } from '@/domain/types';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop } from '@/components/ui/Section';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { openBlob } from '@/lib/download';
import { fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';

/** §28 (D3 gate): developer and investment-company capability requests. */
const STATUSES = ['pending', 'approved', 'rejected', 'changes_requested'] as const;
const TYPES = ['property_developer', 'investment_company'] as const;

/** §28.2 document metadata; the API module types `documents` loosely. */
interface CapabilityDocument {
  id: string; capability_type: string; document_type: string; original_name: string;
  mime_type: string; size_bytes: number; version: number; is_current: boolean; uploaded_at: string;
}

const statusTone = (s: string) => (s === 'approved' || s === 'active' ? 'green' : s === 'rejected' ? 'red' : s === 'pending' ? 'amber' : s === 'changes_requested' ? 'sky' : 'neutral');

export function CapabilitiesTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <CapabilityDetail id={id} />;
  return <CapabilityIndex />;
}

function CapabilityIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState<(typeof STATUSES)[number] | ''>('pending');
  const [type, setType] = useState<(typeof TYPES)[number] | ''>('');
  const q = useQuery({
    queryKey: ['capability-requests', { page, status, type }],
    queryFn: () => api.offices.capabilityRequests({ page, status: status || undefined, type: type || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={STATUSES.map((s) => ({ value: s, label: t(`organizations.capabilityStatus.${s}`) }))} />
        <FilterSelect label={t('organizations.capabilityReview.type')} value={type} onChange={(v) => { setType(v); setPage(1); }}
          options={TYPES.map((s) => ({ value: s, label: t(`organizations.requirements.types.${s}`) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/capabilities/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          { key: 'org', header: t('organizations.cols.name'), cell: (r) => r.organization?.commercial_name ?? r.organization_id },
          { key: 'type', header: t('organizations.capability'), cell: (r) => t(`organizations.requirements.types.${r.capability_type}`) },
          { key: 'v', header: t('organizations.submission'), cell: (r) => <span className="num">{r.submission_version}</span> },
          { key: 'status', header: t('ui.status'), cell: (r) => <Badge tone={statusTone(r.status)}>{t(`organizations.capabilityStatus.${r.status}`, { defaultValue: r.status })}</Badge> },
          { key: 'at', header: t('ui.createdAt'), cell: (r) => fmtDateTime(r.submitted_at) },
        ]} />
    </>
  );
}

function CapabilityDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ['capability-requests', id], queryFn: () => api.offices.capabilityRequest(id) });
  const [decision, setDecision] = useState<VerificationDecisionValue | null>(null);
  const mut = useMutation({
    mutationFn: (reason?: string) => api.offices.decideCapability(id, decision!, decision === 'approved' ? undefined : reason),
    onSuccess: () => { setDecision(null); void qc.invalidateQueries({ queryKey: ['capability-requests'] }); },
  });
  const [openError, setOpenError] = useState<string | null>(null);
  const [opening, setOpening] = useState<string | null>(null);
  const openDoc = (docId: string) => {
    setOpenError(null);
    setOpening(docId);
    api.offices.capabilityDocument(docId).then(openBlob, (e: unknown) => setOpenError(errorMessage(e))).finally(() => setOpening(null));
  };

  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const row = q.data.request;
  const documents = q.data.documents as CapabilityDocument[];
  const hints: Record<VerificationDecisionValue, string> = {
    approved: t('organizations.capabilityReview.approveHint'),
    rejected: t('organizations.capabilityReview.rejectHint'),
    changes_requested: t('organizations.capabilityReview.changesHint'),
  };
  const titles: Record<VerificationDecisionValue, string> = {
    approved: t('organizations.approve'), rejected: t('organizations.reject'), changes_requested: t('organizations.capabilityReview.requestChanges'),
  };

  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div className="flex items-center gap-3">
          <Button size="icon" variant="ghost" aria-label={t('common.back')} onClick={() => navigate('/offices/capabilities')}>
            <ArrowRight className="ltr:rotate-180" />
          </Button>
          <div>
            <h2 className="text-lg font-semibold">{q.data.organization.commercial_name}</h2>
            <p className="flex items-center gap-2 text-[13px] text-ink-500">
              {t(`organizations.requirements.types.${row.capability_type}`)}
              <Badge tone={statusTone(row.status)}>{t(`organizations.capabilityStatus.${row.status}`, { defaultValue: row.status })}</Badge>
            </p>
          </div>
        </div>
        {row.status === 'pending' && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setDecision('approved')}>{t('organizations.approve')}</Button>
            <Button size="sm" variant="secondary" onClick={() => setDecision('changes_requested')}>{t('organizations.capabilityReview.requestChanges')}</Button>
            <Button size="sm" variant="danger" onClick={() => setDecision('rejected')}>{t('organizations.reject')}</Button>
          </div>
        )}
      </div>
      <div className={cn('grid gap-4 py-5 sm:grid-cols-2 lg:grid-cols-3', GUTTER)}>
        <Prop label={t('ui.createdAt')}>{fmtDateTime(row.submitted_at)}</Prop>
        <Prop label={t('organizations.submission')}><span className="num">{row.submission_version}</span></Prop>
        <Prop label={t('organizations.capabilityReview.decidedAt')}>{row.decided_at ? fmtDateTime(row.decided_at) : '—'}</Prop>
        <Prop label={t('organizations.capabilityReview.orgCapabilities')}>
          <span className="flex flex-wrap gap-1.5">
            {q.data.capabilities.length ? q.data.capabilities.map((c) => (
              <Badge key={c.type} tone={statusTone(c.status)}>
                {t(`organizations.requirements.types.${c.type === 'real_estate_office' ? 'office' : c.type}`, { defaultValue: c.type })}: {t(`organizations.capabilityStatus.${c.status}`, { defaultValue: c.status })}
              </Badge>
            )) : '—'}
          </span>
        </Prop>
        {row.decision_reason && (
          <Prop label={t('organizations.capabilityReview.decisionReason')}><bdi className="whitespace-pre-wrap">{row.decision_reason}</bdi></Prop>
        )}
      </div>

      <section className={cn('border-t border-line py-5', GUTTER)}>
        <h3 className="text-sm font-semibold text-ink-900">{t('organizations.capabilityReview.documents')}</h3>
        <p className="mt-1 text-xs text-ink-500">{t('organizations.capabilityReview.logged')}</p>
        {openError && <p role="alert" className="mt-2 text-xs text-red-700">{openError}</p>}
        {!documents.length ? (
          <p className="mt-3 text-[13px] text-ink-500">{t('organizations.capabilityReview.noDocuments')}</p>
        ) : (
          <ul className="mt-3 divide-y divide-line border-y border-line">
            {documents.map((d) => (
              <li key={d.id} className="flex flex-wrap items-center justify-between gap-3 py-2.5 text-[13px]">
                <span className="flex min-w-0 items-center gap-2">
                  <FileText className="size-4 shrink-0 text-ink-400" aria-hidden />
                  <span className="min-w-0">
                    <span className="block truncate font-medium text-ink-900"><bdi>{d.original_name}</bdi></span>
                    <span dir="ltr" className="num block text-xs text-ink-500">
                      {d.document_type} · {t('organizations.capabilityReview.version', { n: d.version })} · {fmtNumber(Math.round(d.size_bytes / 1024))} KB · {fmtDateTime(d.uploaded_at)}
                    </span>
                  </span>
                  {d.is_current && <Badge tone="green">{t('organizations.capabilityReview.current')}</Badge>}
                </span>
                <Button size="sm" variant="secondary" loading={opening === d.id} onClick={() => openDoc(d.id)}>{t('organizations.capabilityReview.open')}</Button>
              </li>
            ))}
          </ul>
        )}
      </section>

      <ConfirmDialog open={!!decision} onClose={() => setDecision(null)} title={decision ? titles[decision] : ''}
        reason={decision === 'approved' ? undefined : 'required'} danger={decision === 'rejected'}
        confirmLabel={t('common.confirm')} loading={mut.isPending} error={mut.error} onConfirm={(reason) => mut.mutate(reason)}>
        {decision && <p className="text-[13px] text-ink-600">{hints[decision]}</p>}
      </ConfirmDialog>
    </>
  );
}
