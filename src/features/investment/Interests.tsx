import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Download, TrendingUp } from 'lucide-react';
import { api } from '@/api';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { Dialog, Field, inputClass } from '@/components/ui/Dialog';
import { errorFor, FormError, TextArea } from '@/components/ui/Form';
import { MaskedPhone } from '@/components/domain/MaskedPhone';
import { PersonName } from '@/components/domain/PersonName';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { saveBlob } from '@/lib/download';
import { fmtAmount, fmtDateTime, fmtNumber } from '@/lib/format';
import { cn } from '@/lib/cn';
import { InvestmentTabs } from './investmentUi';

/** §30.22–30.24: registrations of interest (masked numbers), one reveal at a time, and the CSV export of one opportunity. */
export function InterestsPage() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [params, setParams] = useSearchParams();
  const opportunityId = params.get('opportunity') ?? '';
  const [page, setPage] = useState(1);
  const [exporting, setExporting] = useState(false);

  const opportunities = useQuery({
    queryKey: ['investments', 'opportunities', 'all'],
    queryFn: () => api.investments.opportunities({ per_page: 100 }),
    enabled: can(permissions, 'investments.view'),
    staleTime: 60_000,
  });
  const titleOf = (id: string) => opportunities.data?.data.find((o) => o.id === id)?.title;
  const q = useQuery({
    queryKey: ['investments', 'interests', { page, opportunityId }],
    queryFn: () => api.investments.interests({ page, opportunity_id: opportunityId || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;

  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.interests')} subtitle={t('investments.interestsSubtitle')} tabs={<InvestmentTabs />}
        actions={
          <Button size="sm" disabled={!opportunityId} title={opportunityId ? undefined : t('investments.exportNeedsOpportunity')} onClick={() => setExporting(true)}>
            <Download />{t('ui.export')}
          </Button>
        } />
      <FilterBar>
        <select aria-label={t('investments.cols.opportunity')} title={t('investments.cols.opportunity')} className={cn(inputClass, 'h-9 w-auto max-w-md py-0 pe-8')}
          value={opportunityId} onChange={(e) => { setPage(1); setParams(e.target.value ? { opportunity: e.target.value } : {}); }}>
          <option value="">{t('investments.allOpportunities')}</option>
          {opportunityId && !titleOf(opportunityId) && <option value={opportunityId}>{opportunityId.slice(0, 8)}…</option>}
          {(opportunities.data?.data ?? []).map((o) => <option key={o.id} value={o.id}>{o.title} ({fmtNumber(o.interest_count ?? 0)})</option>)}
        </select>
        {!opportunityId && <span className="text-xs text-ink-500">{t('investments.exportNeedsOpportunity')}</span>}
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('investments.noInterests')}
        columns={[
          {
            key: 'seeker', header: t('investments.cols.seeker'), cell: (r) => r.seeker
              ? <PersonName name={r.seeker.display_name} role="registrant" />
              : <span className="text-ink-500">{t('investments.deletedAccount')}</span>,
          },
          {
            key: 'phone', header: t('investments.cols.phone'), cell: (r) => r.seeker
              ? <MaskedPhone masked={r.seeker.phone_masked} onReveal={(purpose) => api.investments.revealInterestPhone(r.id, purpose)} />
              : '—',
          },
          { key: 'amount', header: t('investments.cols.amount'), cell: (r) => (r.expected_amount ? <span className="num">{fmtAmount(r.expected_amount.amount, r.expected_amount.currency)}</span> : '—') },
          {
            key: 'opp', header: t('investments.cols.opportunity'), className: 'hidden md:table-cell', cell: (r) => (
              <Link to={`/investment/opportunities/${r.opportunity_id}`} className="text-brand-700 hover:underline" onClick={(e) => e.stopPropagation()}>
                {titleOf(r.opportunity_id) ?? t('ui.open')}
              </Link>
            ),
          },
          { key: 'at', header: t('investments.cols.registered'), cell: (r) => (r.registered_at ? fmtDateTime(r.registered_at) : '—') },
        ]} />
      <ExportDialog opportunityId={opportunityId} title={titleOf(opportunityId)} open={exporting} onClose={() => setExporting(false)} />
    </>
  );
}

/** §30.23: the purpose is required and logged; the file carries full numbers, one access-log row each. */
function ExportDialog({ opportunityId, title, open, onClose }: { opportunityId: string; title?: string; open: boolean; onClose: () => void }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const [purpose, setPurpose] = useState('');
  const [truncated, setTruncated] = useState<number | null>(null);
  const run = useMutation({
    mutationFn: () => api.investments.exportInterests(opportunityId, purpose.trim()),
    onSuccess: (f) => {
      saveBlob(f.blob, f.filename);
      void qc.invalidateQueries({ queryKey: ['audit'] });
      if (f.truncated) setTruncated(f.rowCount ?? 0);
      else onClose();
    },
  });
  useEffect(() => { if (open) { setPurpose(''); setTruncated(null); run.reset(); } }, [open]);
  const valid = purpose.trim().length >= 3;
  return (
    <Dialog open={open} onClose={onClose} title={t('investments.exportTitle')} description={title} footer={
      <>
        <Button size="sm" variant="ghost" onClick={onClose}>{truncated === null ? t('common.cancel') : t('common.close')}</Button>
        {truncated === null && (
          <Button size="sm" variant="primary" loading={run.isPending} disabled={!valid} onClick={() => run.mutate()}><Download />{t('ui.export')}</Button>
        )}
      </>
    }>
      <form className="space-y-4" onSubmit={(e) => { e.preventDefault(); if (valid) run.mutate(); }}>
        <p className="text-[13px] leading-relaxed text-ink-700">{t('investments.exportHint')}</p>
        <Field label={t('investments.fields.purpose')} hint={t('investments.exportPurposeHint')} error={errorFor(run.error, 'purpose')}>
          <TextArea autoFocus minLength={3} maxLength={500} value={purpose} onChange={(e) => setPurpose(e.target.value)} />
        </Field>
        {truncated !== null && <p role="status" className="text-xs text-amber-700">{t('ui.exportTruncated', { n: fmtNumber(truncated) })}</p>}
        <FormError error={run.error} except={['purpose']} />
      </form>
    </Dialog>
  );
}
