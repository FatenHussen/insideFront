import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { AlertTriangle, ArrowRight, ImagePlus, Pencil, Plus, Send, Trash2, TrendingUp } from 'lucide-react';
import { api } from '@/api';
import { INVESTMENT_STATUSES, UNIT_AVAILABILITIES, type InvestmentProject, type ProjectUnit } from '@/api/modules/investments';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { FilterBar, FilterSelect } from '@/components/ui/Filters';
import { DataTable } from '@/components/ui/DataTable';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Select } from '@/components/ui/Form';
import { Banner } from '@/components/ui/Section';
import { ErrorState, Loading } from '@/components/ui/States';
import { GatedNotice, isGated } from '@/features/shared/GatedNotice';
import { errorMessage } from '@/api/errors';
import { fmtDateTime } from '@/lib/format';
import { InvestmentBadge, InvestmentTabs, useEnumLabel, type FileLike } from './investmentUi';
import { ProjectView } from './SubjectViews';
import { ProgressUpdateDialog, ProjectFormDialog, ProjectMediaDialog } from './InsideForms';

/** INSIDE drafts can be edited in these states (§30). */
const EDITABLE = ['draft', 'rejected', 'changes_requested'];

/** §30.1: developer and INSIDE projects, latest change first. */
export function ProjectsList() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const label = useEnumLabel();
  const canPublish = can(usePermissions(), 'investments.publish_inside');
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('');
  const [publisher, setPublisher] = useState('');
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['investments', 'projects', { page, status, publisher }],
    queryFn: () => api.investments.projects({ page, status: status || undefined, publisher_type: publisher || undefined }),
    placeholderData: keepPreviousData,
  });
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  return (
    <>
      <PageHeader icon={TrendingUp} title={t('nav.investment')} subtitle={t('investments.subtitle')} tabs={<InvestmentTabs />}
        actions={canPublish ? <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('investments.newProject')}</Button> : undefined} />
      <FilterBar>
        <FilterSelect label={t('ui.status')} value={status} onChange={(v) => { setStatus(v); setPage(1); }}
          options={INVESTMENT_STATUSES.map((s) => ({ value: s, label: label('status', s) }))} />
        <FilterSelect label={t('investments.cols.publisher')} value={publisher} onChange={(v) => { setPublisher(v); setPage(1); }}
          options={['developer', 'inside'].map((s) => ({ value: s, label: label('publisherType', s) }))} />
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/investment/projects/${r.id}`)} empty={t('ui.noResults')}
        columns={[
          {
            key: 'name', header: t('investments.cols.name'), cell: (r) => (
              <div className="min-w-0">
                <div className="font-medium">{r.name}</div>
                {r.reference && <div className="num text-xs text-ink-500">{r.reference}</div>}
              </div>
            ),
          },
          { key: 'pub', header: t('investments.cols.publisher'), cell: (r) => (r.publisher?.name ? <bdi>{r.publisher.name}</bdi> : label('publisherType', r.publisher_type)) },
          { key: 'status', header: t('ui.status'), cell: (r) => <InvestmentBadge status={r.status} /> },
          { key: 'pct', header: t('investments.cols.completion'), cell: (r) => <span className="num">{r.completion_percentage}%</span> },
          {
            key: 'units', header: t('investments.sections.units'), className: 'hidden md:table-cell',
            cell: (r) => <span className="num">{r.available_units_count ?? '—'} / {r.units_count ?? '—'}</span>,
          },
          { key: 'at', header: t('investments.cols.published'), className: 'hidden lg:table-cell', cell: (r) => (r.published_at ? fmtDateTime(r.published_at) : '—') },
        ]} />
      <ProjectFormDialog open={creating} onClose={() => setCreating(false)}
        onSaved={(p) => { setCreating(false); navigate(`/investment/projects/${p.id}`); }} />
    </>
  );
}

/** §30.2 plus, for INSIDE projects, §30.5–30.8.1: edit, files, unit availability, publish and progress. */
export function ProjectDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const label = useEnumLabel();
  const canPublish = can(usePermissions(), 'investments.publish_inside');
  const [editing, setEditing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [progress, setProgress] = useState(false);
  const [removing, setRemoving] = useState<FileLike | null>(null);

  const key = ['investments', 'projects', 'detail', id];
  const q = useQuery({ queryKey: key, queryFn: () => api.investments.project(id) });
  const store = (p: InvestmentProject) => {
    qc.setQueryData(key, p);
    void qc.invalidateQueries({ queryKey: ['investments', 'projects'] });
  };
  const publish = useMutation({ mutationFn: () => api.investments.publishProject(id), onSuccess: (p) => { setPublishing(false); store(p); } });
  const remove = useMutation({
    mutationFn: (mediaId: string) => api.investments.removeProjectMedia(id, mediaId),
    onSuccess: () => { setRemoving(null); void qc.invalidateQueries({ queryKey: ['investments', 'projects'] }); },
  });
  const unit = useMutation({
    mutationFn: ({ unitId, availability }: { unitId: string; availability: string }) => api.investments.setUnitAvailability(id, unitId, availability),
    onSuccess: store,
  });

  if (q.isPending) return <Loading />;
  if (q.isError && isGated(q.error)) return <GatedNotice phase="D3" flag="INSIDE_FEATURE_INVESTMENTS" />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;

  const p = q.data;
  const inside = p.publisher_type === 'inside' && canPublish;
  const editable = inside && EDITABLE.includes(p.status);

  const unitAction = inside ? (u: ProjectUnit) => (
    <Select aria-label={t('investments.fields.availability')} className="h-8 w-auto py-0" value={u.availability} disabled={unit.isPending}
      onChange={(e) => unit.mutate({ unitId: u.id, availability: e.target.value })}>
      {UNIT_AVAILABILITIES.map((a) => <option key={a} value={a}>{label('status', a)}</option>)}
    </Select>
  ) : undefined;
  const mediaExtra = editable ? (f: FileLike) => (
    <Button size="sm" variant="ghost" aria-label={t('ui.delete')} title={t('ui.delete')} onClick={() => { remove.reset(); setRemoving(f); }}><Trash2 /></Button>
  ) : undefined;

  return (
    <>
      <PageHeader title={p.name} subtitle={label('publisherType', p.publisher_type)} meta={<InvestmentBadge status={p.status} />}
        actions={
          <>
            <Link to="/investment" className="inline-flex h-8 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium text-ink-700 hover:bg-ink-100">
              <ArrowRight className="size-3.5 ltr:rotate-180" aria-hidden />{t('common.back')}
            </Link>
            {editable && (
              <>
                <Button size="sm" onClick={() => setEditing(true)}><Pencil />{t('ui.edit')}</Button>
                <Button size="sm" onClick={() => setUploading(true)}><ImagePlus />{t('investments.uploadMedia')}</Button>
                <Button size="sm" variant="primary" onClick={() => { publish.reset(); setPublishing(true); }}><Send />{t('ui.publish')}</Button>
              </>
            )}
            {inside && p.status === 'published' && (
              <Button size="sm" variant="primary" onClick={() => setProgress(true)}><Plus />{t('investments.addProgress')}</Button>
            )}
          </>
        } />
      {unit.isError && <Banner tone="red" icon={<AlertTriangle />} compact>{errorMessage(unit.error)}</Banner>}
      {p.publisher_type === 'inside' && p.status === 'published' && canPublish && (
        <Banner tone="sky" icon={<TrendingUp />} compact>{t('investments.publishedLocked')}</Banner>
      )}

      <ProjectView project={p} unitAction={unitAction} mediaExtra={mediaExtra} />

      {inside && (
        <>
          <ProjectFormDialog project={p} open={editing} onClose={() => setEditing(false)} onSaved={(saved) => { setEditing(false); store(saved); }} />
          <ProjectMediaDialog projectId={p.id} open={uploading} onClose={() => setUploading(false)} />
          <ProgressUpdateDialog project={p} open={progress} onClose={() => setProgress(false)} />
          <ConfirmDialog open={publishing} onClose={() => setPublishing(false)} title={t('investments.publishProject')}
            description={t('investments.publishHint')} confirmLabel={t('ui.publish')}
            loading={publish.isPending} error={publish.error} onConfirm={() => publish.mutate()} />
          <ConfirmDialog open={!!removing} onClose={() => setRemoving(null)} danger title={t('investments.deleteMedia')}
            description={t('investments.deleteMediaConfirm')} confirmLabel={t('ui.delete')}
            loading={remove.isPending} error={remove.error} onConfirm={() => removing && remove.mutate(removing.id)} />
        </>
      )}
    </>
  );
}
