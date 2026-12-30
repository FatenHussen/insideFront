import { useState } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import type { AuthSettings } from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { Button } from '@/components/ui/Button';
import { Field, inputClass } from '@/components/ui/Dialog';
import { ErrorState, Loading } from '@/components/ui/States';
import { GUTTER } from '@/components/ui/Section';
import { cn } from '@/lib/cn';
import { CatalogPane } from './catalog/CatalogPane';
import { RatesPane } from './RatesPane';
import { SettingsHeader, isCatalogResource, settingsTabs } from './SettingsHeader';
import { SupportContactPane } from './SupportContactPane';

export function SettingsPage() {
  const splat = useParams()['*'] ?? '';
  const { t } = useTranslation();
  const permissions = usePermissions();
  if (splat === 'support') return <SupportContactPane />;
  if (splat === 'auth') return <AuthPane />;
  if (splat === 'rates') return <RatesPane />;
  if (splat === 'requests') return <RequestSettingsPane />;
  if (isCatalogResource(splat)) return <CatalogPane key={splat} resource={splat} />;
  // /settings (or an unknown tab) opens the first tab this staff member may see.
  const first = settingsTabs(t, permissions)[0];
  return first ? <Navigate to={first.to} replace /> : <CatalogPane resource="regions" />;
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
      <SettingsHeader title={t('settings.tabs.auth')} />
      <form className={cn('grid max-w-4xl gap-x-6 gap-y-5 py-7 sm:grid-cols-2', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        {keys.map((key) => (
          <Field key={key} label={t(`settings.auth.${key}`, { defaultValue: key })}>
            <input className={inputClass} type="number" disabled={!canManage} value={Number(values[key])}
              onChange={(e) => setForm({ ...values, [key]: Number(e.target.value) })} />
          </Field>
        ))}
        {canManage && <div className="sm:col-span-2"><Button type="submit" variant="primary" disabled={!form} loading={save.isPending}>{t('common.save')}</Button></div>}
      </form>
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
      <SettingsHeader title={t('settings.tabs.requests')} />
      <form className={cn('max-w-lg space-y-5 py-7', GUTTER)} onSubmit={(e) => { e.preventDefault(); save.mutate(); }}>
        <Field label={t('settings.matchMargin')}>
          <input className={inputClass} type="number" disabled={!canManage} value={value} onChange={(e) => setMargin(Number(e.target.value))} />
        </Field>
        {canManage && <Button type="submit" variant="primary" disabled={margin === null} loading={save.isPending}>{t('common.save')}</Button>}
      </form>
    </>
  );
}
