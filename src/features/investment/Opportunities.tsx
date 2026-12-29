import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ArrowRight, FilePlus, Pencil, Plus, Send, Trash2, TrendingUp, Users } from 'lucide-react';
import { api } from '@/api';
import { INVESTMENT_STATUSES, type InvestmentOpportunity } from '@/api/modules/investments';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { fmtAmount, fmtDate, fmtNumber } from '@/lib/format';
import { InvestmentBadge, InvestmentTabs, useEnumLabel, type FileLike } from './investmentUi';
import { OpportunityView } from './SubjectViews';
import { OpportunityFileDialog, OpportunityFormDialog } from './InsideForms';

const EDITABLE = ['draft', 'rejected', 'changes_requested'];

/** §30.9: company and INSIDE opportunities, latest change first. */
export function OpportunitiesList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = useEnumLabel();
  const canPublish = can(usePermissions(), 'investments.publish_inside');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [publisher, setPublisher] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['investments', 'opportunities', { page, status, publisher }],
    queryFn: () => api.investments.opportunities({ page, status: status || undefined, publisher_type: publisher || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('investments.tabs.opportunities')} tabs={<InvestmentTabs />}
        actions={canPublish ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('investments.newOpportunity')}</Button> : undefined} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={INVESTMENT_STATUSES.map((s) => ({ value: s, label: label('status', s) }))} />
        <FilterSelect label={t('investments.cols.publisher')} value={publisher} onChange={(v) => { setPublisher(v); setPage(1); }}
          options={['company', 'inside'].map((s) => ({ value: s, label: label('publisherType', s) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/investment/opportunities/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          {
            key: 'title', header: t('investments.cols.name'), cell: (r) => (
              <div className="min-w-0">
                <div className="font-medium">{r.title}</div>
                {r.reference && <div className="num text-xs text-ink-500">{r.reference}</div>}
              </div>
            ),
          },
          { key: 'kind', header: t('investments.cols.kind'), cell: (r) => label('oppKind', r.kind) },
          { key: 'pub', header: t('investments.cols.publisher'), className: 'hidden md:table-cell', cell: (r) => (r.publisher?.name ? <bdi>{r.publisher.name}</bdi> : label('publisherType', r.publisher_type)) },
          { key: 'status', header: t('ui.status'), cell: (r) => <InvestmentBadge status={r.status} /> },
          { key: 'cost', header: t('investments.fields.totalCost'), className: 'hidden lg:table-cell', cell: (r) => (r.total_cost ? fmtAmount(r.total_cost.amount, r.total_cost.currency) : '—') },
          { key: 'closes', header: t('investments.fields.collectionCloses'), className: 'hidden lg:table-cell', cell: (r) => (r.collection_closes_on ? fmtDate(`${r.collection_closes_on}T00:00:00`) : '—') },
          { key: 'n', header: t('investments.cols.interests'), cell: (r) => <span className="num">{fmtNumber(r.interest_count ?? 0)}</span> },
        ]} />
      <OpportunityFormDialog open={creating} onClose={() => setCreating(false)}
        onSaved={(o) => { setCreating(false); navigate(`/investment/opportunities/${o.id}`); }} />
    </>
  );
}

/** §30.10 plus, for INSIDE opportunities, §30.13–30.16: edit, files and publish. */
export function OpportunityDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const label = useEnumLabel();
  const permissions = usePermissions();
  const canPublish = can(permissions, 'investments.publish_inside');
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [removing, setRemoving] = useState<FileLike | null>(null);

  const key = ['investments', 'opportunities', 'detail', id];
  const q = useQuery({ queryKey: key, queryFn: () => api.investments.opportunity(id) });
  const store = (o: InvestmentOpportunity) => {
    qc.setQueryData(key, o);
    void qc.invalidateQueries({ queryKey: ['investments', 'opportunities'] });
  };
  const publish = useMutation({ mutationFn: () => api.investments.publishOpportunity(id), onSuccess: (o) => { setPublishing(false); store(o); } });
  const remove = useMutation({
    mutationFn: (fileId: string) => api.investments.removeOpportunityFile(id, fileId),
    onSuccess: () => { setRemoving(null); void qc.invalidateQueries({ queryKey: ['investments', 'opportunities'] }); },
  });

  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const o = q.data;
  const inside = o.publisher_type === 'inside' && canPublish;
  const editable = inside && EDITABLE.includes(o.status);
  const fileExtra = editable ? (f: FileLike) => (
    <Button size="sm" variant="ghost" aria-label={t('ui.delete')} title={t('ui.delete')} onClick={() => { remove.reset(); setRemoving(f); }}><Trash2 /></Button>
  ) : undefined;

  return (
    <>
      <PageHeader title={o.title} subtitle={`${label('oppKind', o.kind)} · ${label('publisherType', o.publisher_type)}`} meta={<InvestmentBadge status={o.status} />}
        actions={
          <>
            <Link to="/investment/opportunities" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-ink-700 hover:bg-ink-100">
              <ArrowRight className="size-3.5 ltr:rotate-180" aria-hidden />{t('common.back')}
            </Link>
            {can(permissions, 'investment_interests.export') && (
              <Link to={`/investment/interests?opportunity=${o.id}`}
                className="inline-flex h-8 items-center gap-1.5 rounded-[10px] border border-line-strong bg-surface px-3 text-[13px] font-medium text-ink-900 hover:bg-ink-100/60">
                <Users className="size-3.5" aria-hidden />{t('investments.viewInterests', { n: o.interest_count ?? 0 })}
              </Link>
            )}
            {editable && (
              <>
                <Button size="sm" onClick={() => setEditing(true)}><Pencil />{t('ui.edit')}</Button>
                <Button size="sm" onClick={() => setUploading(true)}><FilePlus />{t('investments.uploadFile')}</Button>
                <Button size="sm" variant="primary" onClick={() => { publish.reset(); setPublishing(true); }}><Send />{t('ui.publish')}</Button>
              </>
            )}
          </>
        } />

      <OpportunityView opportunity={o} fileExtra={fileExtra} />

      {inside && (
        <>
          <OpportunityFormDialog opportunity={o} open={editing} onClose={() => setEditing(false)} onSaved={(saved) => { setEditing(false); store(saved); }} />
          <OpportunityFileDialog opportunityId={o.id} open={uploading} onClose={() => setUploading(false)} />
          <ConfirmDialog open={publishing} onClose={() => setPublishing(false)} title={t('investments.publishOpportunity')}
            description={t('investments.publishOppHint')} confirmLabel={t('ui.publish')}
            loading={publish.isPending} error={publish.error} onConfirm={() => publish.mutate()} />
          <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger title={t('investments.deleteMedia')}
            description={t('investments.deleteMediaConfirm')} confirmLabel={t('ui.delete')}
            loading={remove.isPending} error={remove.error} onConfirm={() => removing && remove.mutate(removing.id)} />
        </>
      )}
    </>
  );
}
