import { useState } from 'react';
import { useParams } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { Settings2 } from 'lucide-react';
import { api } from '@/api';
import type { AuthSettings, CatalogResource } from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { DataTable } from '@/components/ui/DataTable';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER } from '@/components/ui/Section';
import { fmtDateTime } from '@/lib/format';
import { cn } from '@/lib/cn';

const CATALOG: CatalogResource[] = ['regions', 'neighborhoods', 'property-types', 'property-purposes', 'attributes', 'attribute-options'];

export function SettingsPage() {
  const splat = useParams()['*'] ?? '';
  if (splat === 'auth') return <AuthPane />;
  if (splat === 'rates') return <RatesPane />;
  if (splat === 'requests') return <RequestSettingsPane />;
  if (CATALOG.includes(splat as CatalogResource)) return <CatalogPane resource={splat as CatalogResource} />;
  return <CatalogPane resource="regions" />;
}

function settingsTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'catalog.view') ? CATALOG.map((r) => ({ to: r === 'regions' ? '/settings' : `/settings/${r}`, label: t(`settings.catalog.${r}`) })) : []),
    ...(can(permissions, 'settings.view') ? [{ to: '/settings/auth', label: t('settings.tabs.auth') }, { to: '/settings/requests', label: t('settings.tabs.requests') }] : []),
    ...(can(permissions, 'exchange_rates.view') ? [{ to: '/settings/rates', label: t('settings.tabs.rates') }] : []),
  ];
}

function CatalogPane({ resource }: { resource: CatalogResource }) {
  const { t, i18n } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['catalog', resource, page],
    queryFn: () => api.settings.catalog(resource, { page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Settings2} title={t('nav.settings')} subtitle={t('settings.subtitle')} tabs={<TabLinks items={settingsTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'code', header: t('settings.cols.code'), cell: (r) => r.code },
          { key: 'name', header: t('settings.cols.name'), cell: (r) => (i18n.language === 'en' ? (r.name_en ?? r.label_en) : (r.name_ar ?? r.label_ar)) ?? '—' },
          { key: 'active', header: t('ui.status'), cell: (r) => <Badge tone={r.is_active ? 'green' : 'neutral'}>{r.is_active ? t('ui.active') : t('ui.inactive')}</Badge> },
        ]} />
    </>
  );
}

function AuthPane() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const canManage = can(permissions, 'settings.manage');
  const q = useQuery({ queryKey: ['settings', 'auth'], queryFn: api.settings.authentication });
  const [form, setForm] = useState<AuthSettings | null>(null);
  const values = form ?? q.data;
  const save = useMutation({
    mutationFn: () => api.settings.updateAuthentication(values!),
    onSuccess: () => { setForm(null); void qc.invalidateQueries({ queryKey: ['settings', 'auth'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError || !values) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  const keys = (Object.keys(values) as (keyof AuthSettings)[]).filter((k) => k !== 'supported_languages');
  return (
    <>
      <PageHeader icon={Settings2} title={t('settings.tabs.auth')} tabs={<TabLinks items={settingsTabs(t, permissions)} />} />
      <form className={cn('max-w-lg space-y-4 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {keys.map((key) => (
          <Field key={key} label={t(`settings.auth.${key}`, { defaultValue: key })}>
            <input className={inputClass} type="number" disabled={!canManage} value={Number(values[key])}
              onChange={(e) => setForm({ ...values, [key]: Number(e.target.value) })} />
          </Field>
        ))}
        {canManage && <Button type="submit" loading={save.isPending}>{t('common.save')}</Button>}
      </form>
    </>
  );
}

function RatesPane() {
  const { t } = useTranslation();
  const permissions = usePermissions();
  const [page, setPage] = useState(1);
  const q = useQuery({
    queryKey: ['exchange-rates', page],
    queryFn: () => api.settings.exchangeRates({ page }),
    placeholderData: keepPreviousData,
  });
  return (
    <>
      <PageHeader icon={Settings2} title={t('settings.tabs.rates')} tabs={<TabLinks items={settingsTabs(t, permissions)} />} />
      <DataTable query={q} rowKey={(r) => r.id} onPage={setPage} empty={t('ui.noResults')}
        columns={[
          { key: 'pair', header: t('settings.cols.pair'), cell: (r) => `${r.base_currency}/${r.quote_currency}` },
          { key: 'rate', header: t('settings.cols.rate'), cell: (r) => r.rate },
          { key: 'at', header: t('settings.cols.effective'), cell: (r) => fmtDateTime(r.effective_at) },
          { key: 'reason', header: t('common.reason'), cell: (r) => r.reason },
        ]} />
    </>
  );
}

function RequestSettingsPane() {
  const { t } = useTranslation();
  const qc = useQueryClient();
  const permissions = usePermissions();
  const canManage = can(permissions, 'settings.manage');
  const q = useQuery({ queryKey: ['settings', 'requests'], queryFn: api.settings.requestSettings });
  const [margin, setMargin] = useState<number | null>(null);
  const value = margin ?? q.data?.match_budget_margin_percent;
  const save = useMutation({
    mutationFn: () => api.settings.updateRequestSettings(value!),
    onSuccess: () => { setMargin(null); void qc.invalidateQueries({ queryKey: ['settings', 'requests'] }); },
  });
  if (q.isPending) return <Loading />;
  if (q.isError || value === undefined) return <ErrorState error={q.error} onRetry={() => q.refetch()} />;
  return (
    <>
      <PageHeader icon={Settings2} title={t('settings.tabs.requests')} tabs={<TabLinks items={settingsTabs(t, permissions)} />} />
      <form className={cn('max-w-lg space-y-4 py-6', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t('settings.matchMargin')}>
          <input className={inputClass} type="number" disabled={!canManage} value={value} onChange={(e) => setMargin(Number(e.target.value))} />
        </Field>
        {canManage && <Button type="submit" loading={save.isPending}>{t('common.save')}</Button>}
      </form>
    </>
  );
}
