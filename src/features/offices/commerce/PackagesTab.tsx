import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Layers, Pencil, Plus } from 'lucide-react';
import { api } from '@/api';
import type { Package, PackageVersion } from '@/api/modules/commerce';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { DataTable } from '@/components/ui/DataTable';
import { Badge, type Tone } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { Empty, ErrorState, Loading } from '@/components/ui/States';
import { GUTTER, Prop, SectionHeader } from '@/components/ui/Section';
import { fmtAmount, fmtDateTime, localName } from '@/lib/format';
import { cn } from '@/lib/cn';
import { PackageDialog, VersionDialog } from './PackageDialogs';

const STATUS_TONE: Record<PackageVersion['status'], Tone> = { published: 'green', draft: 'amber', retired: 'neutral' };
const publishedOf = (pkg: Package) => pkg.versions?.find((v) => v.status === 'published');

export function PackagesTab() {
  const id = useParams()['*'] ?? '';
  if (id) return <PackageDetail id={id} />;
  return <PackageIndex />;
}

function PackageIndex() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const canManage = can(usePermissions(), 'packages.manage');
  const [page, setPage] = useState(1);
  const [creating, setCreating] = useState(false);
  const q = useQuery({
    queryKey: ['packages', page],
    queryFn: () => api.commerce.packages({ page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} onRowClick={(r) => navigate(`/offices/packages/${r.id}`)}
        empty={t('ui.noResults')} emptyIcon={<Layers />}
        toolbarEnd={canManage && <Button size="sm" variant="primary" onClick={() => setCreating(true)}><Plus />{t('commerce.packages.create')}</Button>}
        columns={[
          { key: 'order', header: t('commerce.cols.order'), cell: (r) => <span className="num">{r.display_order}</span>, className: 'w-20' },
          { key: 'code', header: t('commerce.cols.code'), cell: (r) => <bdi dir="ltr" className="font-mono text-[12.5px]">{r.code}</bdi> },
          { key: 'name', header: t('commerce.cols.name'), cell: (r) => localName(r) },
          {
            key: 'published', header: t('commerce.cols.published'), cell: (r) => {
              const v = publishedOf(r);
              return v
                ? <span className="num">{t('commerce.versions.label', { n: v.version_number })} · {fmtAmount(v.price_amount, v.price_currency)}</span>
                : <span className="text-ink-500">{t('commerce.packages.noPublished')}</span>;
            },
          },
          { key: 'active', header: t('ui.status'), cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'}>{r.is_active ? t('ui.active') : t('commerce.packages.inactive')}</Badge> },
        ]} />
      {creating && <PackageDialog onClose={() => setCreating(false)} onSaved={(saved) => navigate(`/offices/packages/${saved.id}`)} />}
    </>
  );
}

function PackageDetail({ id }: { id: string }) {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'packages.manage');
  const q = useQuery({ queryKey: ['packages', id], queryFn: () => api.commerce.package(id) });
  const [editing, setEditing] = useState(false);
  const [toggling, setToggling] = useState(false);
  const [versionForm, setVersionForm] = useState<{ version?: PackageVersion } | null>(null);
  const [publishing, setPublishing] = useState<PackageVersion | null>(null);
  const refresh = () => { void qc.invalidateQueries({ queryKey: ['packages'] }); };

  const toggle = useMutation({
    mutationFn: (active: boolean) => api.commerce.updatePackage(id, { is_active: active }),
    onSuccess: () => { setToggling(false); refresh(); },
  });
  const publish = useMutation({
    mutationFn: (version: PackageVersion) => api.commerce.publishVersion(version.id),
    onSuccess: () => { setPublishing(null); refresh(); },
  });

  if (q.isPending) return <Loading />;
  if (q.isError) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const pkg = q.data;
  const versions = pkg.versions ?? [];
  const current = publishedOf(pkg);

  return (
    <>
      <div className={cn('flex flex-wrap items-center justify-between gap-3 border-b border-line py-4', GUTTER)}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h2 className="text-lg font-semibold text-ink-950">{localName(pkg)}</h2>
            <Badge tone={pkg.is_active ? 'green' : 'neutral'}>{pkg.is_active ? t('ui.active') : t('commerce.packages.inactive')}</Badge>
          </div>
          <p className="text-[13px] text-ink-500">
            <bdi dir="ltr" className="font-mono">{pkg.code}</bdi> · {t('commerce.packages.displayOrder')}: <span className="num">{pkg.display_order}</span>
            {' · '}{current ? t('commerce.versions.label', { n: current.version_number }) : t('commerce.packages.noPublished')}
          </p>
        </div>
        {canManage && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" onClick={() => setEditing(true)}><Pencil />{t('commerce.packages.edit')}</Button>
            <Button size="sm" variant={pkg.is_active ? 'danger' : 'secondary'} onClick={() => { toggle.reset(); setToggling(true); }}>
              {pkg.is_active ? t('commerce.packages.deactivate') : t('commerce.packages.activate')}
            </Button>
            <Button size="sm" variant="primary" onClick={() => setVersionForm({})}><Plus />{t('commerce.versions.create')}</Button>
          </div>
        )}
      </div>

      <SectionHeader icon={<Layers />} title={t('commerce.packages.versions')} description={t('commerce.packages.versionsHint')} />
      {versions.length === 0 ? <Empty message={t('commerce.packages.noVersions')} className="py-10" /> : (
        <ul className={cn('space-y-3 pb-8', GUTTER)}>
          {versions.map((v) => (
            <VersionCard key={v.id} version={v} canManage={canManage}
              onEdit={() => setVersionForm({ version: v })}
              onPublish={() => { publish.reset(); setPublishing(v); }} />
          ))}
        </ul>
      )}

      {editing && <PackageDialog pkg={pkg} onClose={() => setEditing(false)} />}
      {versionForm && (
        <VersionDialog packageId={pkg.id} version={versionForm.version}
          template={versionForm.version ? undefined : current ?? versions[0]} onClose={() => setVersionForm(null)} />
      )}
      <ConfirmDialog open={toggling} onClose={() => setToggling(false)} danger={pkg.is_active}
        title={pkg.is_active ? t('commerce.packages.deactivate') : t('commerce.packages.activate')}
        description={pkg.is_active ? t('commerce.packages.deactivateHint') : t('commerce.packages.activateHint')}
        confirmLabel={pkg.is_active ? t('commerce.packages.deactivate') : t('commerce.packages.activate')}
        loading={toggle.isPending} error={toggle.error} onConfirm={() => toggle.mutate(!pkg.is_active)} />
      <ConfirmDialog open={!!publishing} onClose={() => setPublishing(null)}
        title={t('commerce.versions.publishTitle', { n: publishing?.version_number ?? '' })}
        description={
          <>
            <p>{t('commerce.versions.publishHint')}</p>
            {current && current.id !== publishing?.id && <p className="mt-2">{t('commerce.versions.publishRetires', { n: current.version_number })}</p>}
          </>
        }
        confirmLabel={t('commerce.versions.publish')} loading={publish.isPending} error={publish.error}
        onConfirm={() => { if (publishing) publish.mutate(publishing); }} />
    </>
  );
}

function VersionCard({ version: v, canManage, onEdit, onPublish }: {
  version: PackageVersion; canManage: boolean; onEdit: () => void; onPublish: () => void;
}) {
  const { t, i18n } = useTranslation();
  const en = i18n.language === 'en';
  const isPublished = v.status === 'published';
  const tagline = (en ? v.tagline_en : v.tagline_ar) || (en ? v.tagline_ar : v.tagline_en);
  const description = (en ? v.description_en : v.description_ar) || (en ? v.description_ar : v.description_en);
  const yesNo = (value: boolean) => (value ? t('ui.yes') : t('ui.no'));
  const field = (key: string) => t(`commerce.versions.fields.${key}`);

  return (
    <li className={cn('rounded-xl border bg-surface', isPublished ? 'border-green-600/50 ring-1 ring-green-600/20' : 'border-line')}>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-semibold text-ink-950">{t('commerce.versions.label', { n: v.version_number })}</span>
            <Badge tone={STATUS_TONE[v.status]} dot>{t(`commerce.versions.status.${v.status}`)}</Badge>
            {isPublished && <span className="text-xs font-medium text-green-700">{t('commerce.versions.current')}</span>}
          </div>
          <p className="mt-0.5 truncate text-[13px] text-ink-700">
            {(en ? v.name_en : v.name_ar) || v.name_ar}{tagline ? ` — ${tagline}` : ''}
          </p>
        </div>
        {v.status === 'draft' && canManage && (
          <div className="flex gap-2">
            <Button size="sm" onClick={onEdit}><Pencil />{t('commerce.versions.editDraft')}</Button>
            <Button size="sm" variant="primary" onClick={onPublish}>{t('commerce.versions.publish')}</Button>
          </div>
        )}
      </div>
      <dl className="grid gap-x-6 px-4 sm:grid-cols-2 lg:grid-cols-3">
        <Prop label={t('commerce.price')}><span className="num">{fmtAmount(v.price_amount, v.price_currency)}</span></Prop>
        <Prop label={t('commerce.versions.pricePerListing')}>
          <span className="num">{v.price_per_listing ? fmtAmount(v.price_per_listing.amount, v.price_per_listing.currency) : '—'}</span>
        </Prop>
        <Prop label={field('duration_days')}><span className="num">{v.duration_days}</span></Prop>
        <Prop label={field('listing_limit')}><span className="num">{v.listing_limit}</span></Prop>
        <Prop label={field('featured_credit')}><span className="num">{v.featured_credit}</span></Prop>
        <Prop label={field('social_publication_quota')}><span className="num">{v.social_publication_quota}</span></Prop>
        <Prop label={field('includes_verified_badge')}>{yesNo(v.includes_verified_badge)}</Prop>
        <Prop label={field('includes_search_priority')}>{yesNo(v.includes_search_priority)}</Prop>
        <Prop label={field('trial_available')}>{yesNo(v.trial_available)}</Prop>
        {v.published_at && <Prop label={t('commerce.versions.publishedAt')}>{fmtDateTime(v.published_at)}</Prop>}
      </dl>
      {description && <p className="whitespace-pre-line border-t border-line px-4 py-3 text-[13px] leading-relaxed text-ink-700">{description}</p>}
    </li>
  );
}
