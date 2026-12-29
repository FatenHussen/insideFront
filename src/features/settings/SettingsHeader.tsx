import type { ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { Settings2 } from 'lucide-react';
import type { CatalogResource } from '@/api/modules/settings';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';

export const CATALOG_RESOURCES: CatalogResource[] = ['regions', 'neighborhoods', 'property-types', 'property-purposes', 'attributes', 'attribute-options'];

export const isCatalogResource = (value: string): value is CatalogResource => (CATALOG_RESOURCES as string[]).includes(value);

/** The settings tabs the staff member may open, in display order. */
export function settingsTabs(t: (k: string) => string, permissions: readonly string[]) {
  return [
    ...(can(permissions, 'catalog.view') ? CATALOG_RESOURCES.map((r) => ({ to: `/settings/${r}`, label: t(`settings.catalog.${r}`) })) : []),
    ...(can(permissions, 'settings.view') ? [
      { to: '/settings/support', label: t('settings.tabs.support') },
      { to: '/settings/auth', label: t('settings.tabs.auth') },
      { to: '/settings/requests', label: t('settings.tabs.requests') },
    ] : []),
    ...(can(permissions, 'exchange_rates.view') ? [{ to: '/settings/rates', label: t('settings.tabs.rates') }] : []),
  ];
}

/** Page header shared by every settings pane, with the tab row. */
export function SettingsHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  const { t } = useTranslation();
  const permissions = usePermissions();
  return <PageHeader icon={Settings2} title={title} subtitle={subtitle} actions={actions} tabs={<TabLinks items={settingsTabs(t, permissions)} />} />;
}
