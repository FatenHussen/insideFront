import { useState, type ReactNode } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { ListTree, Pencil, Plus, Power, PowerOff } from 'lucide-react';
import { api } from '@/api';
import { REGION_KINDS, type CatalogFilters, type CatalogRecord, type CatalogResource, type RegionKind } from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { DataTable, type Column } from '@/components/ui/DataTable';
import { FilterBar, FilterSelect, SearchInput } from '@/components/ui/Filters';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { SettingsHeader } from '../SettingsHeader';
import { AttributeMappingDialog } from './AttributeMappingDialog';
import { CatalogDialog } from './CatalogDialog';
import { ADMIN_CATALOG, itemName, otherName, recordName, useAttributeDefinitions, useRegionTree } from './shared';

type ActiveFilter = '' | 'active' | 'inactive';

/** A catalog resource (§12): filters, the list (inactive rows included), create, edit, activate/deactivate. */
export function CatalogPane({ resource }: { resource: CatalogResource }) {
  const { t, i18n } = useTranslation();
  const lang = i18n.language;
  const qc = useQueryClient();
  const canManage = can(usePermissions(), 'catalog.manage');
  const tree = useRegionTree();
  const attributes = useAttributeDefinitions(resource === 'attribute-options');

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [active, setActive] = useState<ActiveFilter>('');
  const [kind, setKind] = useState<RegionKind | ''>('');
  const [governorateId, setGovernorateId] = useState('');
  const [regionId, setRegionId] = useState('');
  const [attributeId, setAttributeId] = useState('');
  const [editing, setEditing] = useState<CatalogRecord | 'new' | null>(null);
  const [toggling, setToggling] = useState<CatalogRecord | null>(null);
  const [mapping, setMapping] = useState<CatalogRecord | null>(null);

  const term = search.trim();
  const filters: CatalogFilters = {
    page,
    search: term.length >= 2 ? term.slice(0, 100) : undefined,
    is_active: active === '' ? undefined : active === 'active',
    ...(resource === 'regions' ? { kind: kind || undefined, parent_id: governorateId || undefined } : {}),
    ...(resource === 'neighborhoods' ? { region_id: regionId || undefined } : {}),
    ...(resource === 'attribute-options' ? { attribute_definition_id: attributeId || undefined } : {}),
  };
  const q = useQuery({
    queryKey: [ADMIN_CATALOG, resource, filters],
    queryFn: () => api.settings.catalog(resource, filters),
    placeholderData: keepPreviousData,
  });

  /** Admin lists, the public catalog (pickers and names elsewhere) and property-type schemas. */
  const refresh = () => {
    void qc.invalidateQueries({ queryKey: [ADMIN_CATALOG] });
    void qc.invalidateQueries({ queryKey: ['catalog'] });
  };
  const toggle = useMutation({
    mutationFn: (r: CatalogRecord) => api.settings.updateCatalog(resource, r.id, { is_active: !r.is_active }),
    onSuccess: () => { setToggling(null); refresh(); },
  });
  const filter = <T,>(set: (v: T) => void) => (v: T) => { set(v); setPage(1); };

  const attributeName = (id: string | undefined) => {
    const a = id ? attributes.data?.data.find((x) => x.id === id) : undefined;
    return a ? recordName(a, lang) : '—';
  };
  const regionName = (id: string | null | undefined) => {
    const r = id ? tree.byId.get(id) : undefined;
    return r ? itemName(r, lang) : '—';
  };
  const regionsOf = governorateId ? tree.childrenOf(governorateId) : [];

  const nameColumn: Column<CatalogRecord> = {
    key: 'name', header: t('settings.cols.name'),
    cell: (r) => (
      <div className="min-w-0">
        <p className="font-medium text-ink-950">{recordName(r, lang)}</p>
        {otherName(r, lang) && <p className="text-xs text-ink-500">{otherName(r, lang)}</p>}
      </div>
    ),
  };
  const codeColumn: Column<CatalogRecord> = {
    key: 'code', header: t('settings.cols.code'), cell: (r) => <bdi dir="ltr" className="num text-ink-700">{r.code}</bdi>,
  };
  const orderColumn: Column<CatalogRecord> = {
    key: 'order', header: t('settings.cols.order'), className: 'hidden md:table-cell', cell: (r) => <span className="num">{r.display_order ?? '—'}</span>,
  };
  const statusColumn: Column<CatalogRecord> = {
    key: 'active', header: t('ui.status'),
    cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'}>{r.is_active ? t('ui.active') : t('ui.inactive')}</Badge>,
  };
  const actionsColumn: Column<CatalogRecord> = {
    key: 'actions', header: <span className="sr-only">{t('ui.actions')}</span>, className: 'text-end',
    cell: (r) => (
      <div className="flex justify-end gap-1">
        {resource === 'property-types' && r.is_active && (
          <Button size="sm" variant="ghost" onClick={() => setMapping(r)}><ListTree />{t('settings.actions.attributes')}</Button>
        )}
        {canManage && (
          <>
            <Button size="sm" variant="ghost" onClick={() => setEditing(r)}><Pencil />{t('ui.edit')}</Button>
            <Button size="sm" variant="ghost" onClick={() => setToggling(r)}>
              {r.is_active ? <PowerOff /> : <Power />}{r.is_active ? t('settings.actions.deactivate') : t('settings.actions.activate')}
            </Button>
          </>
        )}
      </div>
    ),
  };

  const specific: Record<CatalogResource, Column<CatalogRecord>[]> = {
    regions: [
      { key: 'kind', header: t('settings.cols.kind'), cell: (r) => (r.kind ? <Badge tone={r.kind === 'governorate' ? 'brand' : 'neutral'}>{t(`settings.kind.${r.kind}`)}</Badge> : '—') },
      { key: 'parent', header: t('settings.cols.parent'), cell: (r) => regionName(r.parent_id) },
    ],
    neighborhoods: [{ key: 'region', header: t('settings.cols.region'), cell: (r) => regionName(r.region_id) }],
    'property-types': [{ key: 'icon', header: t('settings.cols.icon'), className: 'hidden lg:table-cell', cell: (r) => <bdi dir="ltr" className="text-ink-700">{r.icon_key ?? '—'}</bdi> }],
    'property-purposes': [],
    attributes: [
      { key: 'type', header: t('settings.cols.valueType'), cell: (r) => (r.value_type ? t(`settings.valueType.${r.value_type}`) : '—') },
      { key: 'group', header: t('settings.cols.group'), className: 'hidden md:table-cell', cell: (r) => (r.display_group ? t(`settings.displayGroup.${r.display_group}`) : '—') },
      { key: 'limits', header: t('settings.cols.limits'), className: 'hidden lg:table-cell', cell: (r) => <bdi dir="ltr" className="num text-ink-700">{limitsOf(r)}</bdi> },
    ],
    'attribute-options': [{ key: 'attribute', header: t('settings.cols.attribute'), cell: (r) => attributeName(r.attribute_definition_id) }],
  };

  const columns = [
    codeColumn, nameColumn, ...specific[resource],
    ...(resource === 'attributes' ? [] : [orderColumn]),
    statusColumn,
    ...(canManage || resource === 'property-types' ? [actionsColumn] : []),
  ];

  let extraFilters: ReactNode = null;
  if (resource === 'regions') {
    extraFilters = (
      <>
        <FilterSelect label={t('settings.filters.kind')} value={kind} onChange={filter(setKind)}
          options={REGION_KINDS.map((k) => ({ value: k, label: t(`settings.kind.${k}`) }))} />
        <FilterSelect label={t('settings.filters.governorate')} value={governorateId} onChange={filter(setGovernorateId)}
          options={tree.governorates.map((g) => ({ value: g.id, label: itemName(g, lang) }))} />
      </>
    );
  } else if (resource === 'neighborhoods') {
    extraFilters = (
      <>
        <FilterSelect label={t('settings.filters.governorate')} value={governorateId}
          onChange={(v) => { setGovernorateId(v); setRegionId(v && tree.childrenOf(v).length === 0 ? v : ''); setPage(1); }}
          options={tree.governorates.map((g) => ({ value: g.id, label: itemName(g, lang) }))} />
        {governorateId && regionsOf.length > 0 && (
          <FilterSelect label={t('settings.filters.region')} value={regionId} onChange={filter(setRegionId)}
            options={regionsOf.map((r) => ({ value: r.id, label: itemName(r, lang) }))} />
        )}
      </>
    );
  } else if (resource === 'attribute-options') {
    extraFilters = (
      <FilterSelect label={t('settings.filters.attribute')} value={attributeId} onChange={filter(setAttributeId)}
        options={(attributes.data?.data ?? []).filter((a) => a.value_type === 'select').map((a) => ({ value: a.id, label: recordName(a, lang) }))} />
    );
  }

  const togglingName = toggling ? recordName(toggling, lang) : '';

  return (
    <>
      <SettingsHeader title={t(`settings.catalog.${resource}`)} subtitle={t(`settings.catalogHint.${resource}`)}
        actions={canManage ? <Button size="sm" variant="primary" onClick={() => setEditing('new')}><Plus />{t(`settings.form.create.${resource}`)}</Button> : undefined} />
      <FilterBar>
        <SearchInput value={search} onChange={filter(setSearch)} placeholder={t('settings.filters.search')} />
        <FilterSelect<Exclude<ActiveFilter, ''>> label={t('ui.status')} value={active} onChange={filter(setActive)}
          options={[{ value: 'active', label: t('ui.active') }, { value: 'inactive', label: t('ui.inactive') }]} />
        {extraFilters}
      </FilterBar>
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} columns={columns}
        empty={t('ui.noResults')} emptyHint={t('ui.noResultsHint')} />

      {editing && (
        <CatalogDialog resource={resource} record={editing === 'new' ? null : editing}
          defaults={{ region_id: regionId || undefined, attribute_definition_id: attributeId || undefined }}
          onClose={() => setEditing(null)} onSaved={refresh} />
      )}
      {mapping && <AttributeMappingDialog type={mapping} canManage={canManage} onClose={() => setMapping(null)} />}
      <ConfirmDialog open={!!toggling} onClose={() => { setToggling(null); toggle.reset(); }}
        title={toggling?.is_active ? t('settings.toggle.deactivateTitle', { name: togglingName }) : t('settings.toggle.activateTitle', { name: togglingName })}
        description={toggling?.is_active ? t('settings.toggle.deactivateHint') : t('settings.toggle.activateHint')}
        danger={!!toggling?.is_active}
        confirmLabel={toggling?.is_active ? t('settings.actions.deactivate') : t('settings.actions.activate')}
        loading={toggle.isPending} error={toggle.error} onConfirm={() => toggling && toggle.mutate(toggling)} />
    </>
  );
}

/** An attribute's own limits: "0 – 50" (numeric, with unit) or "2 – 120" (text length). */
function limitsOf(r: CatalogRecord): string {
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  const range = (min: unknown, max: unknown) => {
    const show = (v: unknown) => (empty(v) ? '…' : String(Number(v)));
    return empty(min) && empty(max) ? '' : `${show(min)} – ${show(max)}`;
  };
  if (r.value_type === 'numeric') return [range(r.numeric_min, r.numeric_max), r.unit].filter(Boolean).join(' ') || '—';
  if (r.value_type === 'text') return range(r.text_min_length, r.text_max_length) || '—';
  return '—';
}
