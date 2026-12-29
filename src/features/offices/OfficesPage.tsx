import type { ComponentType } from 'react';
import { Navigate, useParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { Building2 } from 'lucide-react';
import { PageHeader } from '@/components/ui/PageHeader';
import { TabLinks } from '@/components/ui/Tabs';
import { Empty } from '@/components/ui/States';
import { Badge } from '@/components/ui/Badge';
import { useSession } from '@/features/auth/sessionStore';
import type { Capabilities } from '@/domain/types';
import { OrganizationsTab } from './organizations/OrganizationsTab';
import { CapabilitiesTab } from './organizations/CapabilitiesTab';
import { PackagesTab } from './commerce/PackagesTab';
import { SubscriptionsTab } from './commerce/SubscriptionsTab';
import { DiscountsTab } from './commerce/DiscountsTab';
import { PromotionsTab } from './commerce/PromotionsTab';

interface OfficeTab {
  key: 'organizations' | 'capabilities' | 'packages' | 'subscriptions' | 'discounts' | 'promotions';
  component: ComponentType;
  /** Shown when this returns true for the signed-in staff member. */
  visible: (caps: Capabilities) => boolean;
  /** Delivery gate, shown as a badge on the tab. */
  phase?: 'D3';
}

const has = (caps: Capabilities, section: string) => caps.sections.some((s) => s.key === section);
const perm = (caps: Capabilities, p: string) => caps.permissions.includes(p);

/**
 * "المكاتب والباقات": one page, one tab per API area. Each tab owns its sub-path
 * (`/offices/<tab>/*`, read with useParams()['*']) for its own detail views.
 */
export const OFFICE_TABS: OfficeTab[] = [
  { key: 'organizations', component: OrganizationsTab, visible: (c) => has(c, 'organizations') },
  // D3 gate (`investments`): the server hides the whole investments section while it is closed.
  { key: 'capabilities', component: CapabilitiesTab, phase: 'D3', visible: (c) => c.sections.find((s) => s.key === 'investments')?.actions.review_capabilities === true },
  { key: 'packages', component: PackagesTab, visible: (c) => has(c, 'packages') && perm(c, 'packages.view') },
  { key: 'subscriptions', component: SubscriptionsTab, visible: (c) => has(c, 'packages') && perm(c, 'subscriptions.view') },
  { key: 'discounts', component: DiscountsTab, visible: (c) => has(c, 'discounts') },
  { key: 'promotions', component: PromotionsTab, visible: (c) => has(c, 'promotions') },
];

export function OfficesPage() {
  const { t } = useTranslation();
  const { tab } = useParams();
  const caps = useSession((s) => s.capabilities);
  const tabs = caps ? OFFICE_TABS.filter((x) => x.visible(caps)) : [];
  const current = tabs.find((x) => x.key === tab);

  if (!current) {
    if (tabs[0]) return <Navigate to={`/offices/${tabs[0].key}`} replace />;
    return <Empty message={t('common.forbidden')} className="flex-1" />;
  }

  const Tab = current.component;
  return (
    <>
      <PageHeader icon={Building2} title={t('nav.offices')} subtitle={t('nav.officesSubtitle')}
        tabs={<TabLinks items={tabs.map((x) => ({ to: `/offices/${x.key}`, label: t(`nav.officesTabs.${x.key}`) }))} />}
        meta={current.phase ? <Badge tone="ink">{current.phase}</Badge> : undefined} />
      <div key={current.key} className="flex min-h-0 flex-1 flex-col">
        <Tab />
      </div>
    </>
  );
}
