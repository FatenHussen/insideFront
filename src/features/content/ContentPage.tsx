import { Navigate, useParams } from 'react-router-dom';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { AppScreens } from './AppScreens';
import { BannerDetail, Banners } from './Banners';
import { CampaignDetail, Campaigns } from './Campaigns';
import { Faqs } from './Faqs';
import { LegalPageDetail, LegalPages } from './LegalPages';
import { ContentTabs } from './kit';

/**
 * /content/<tab>/<id>: banners (the index), launch screens, FAQs, terms and privacy
 * (content.view) and campaigns (campaigns.view). Someone who holds only campaigns.view
 * lands on the campaigns tab.
 */
export function ContentPage() {
  const permissions = usePermissions();
  const splat = useParams()['*'] ?? '';
  const [tab, id] = splat.split('/');
  if (tab === 'campaigns' && !can(permissions, 'campaigns.view')) return <Navigate to="/content" replace />;
  if (tab === 'campaigns' && id) return <CampaignDetail id={id} />;
  if (tab === 'campaigns') return <Campaigns />;
  if (!can(permissions, 'content.view') && can(permissions, 'campaigns.view')) return <Navigate to="/content/campaigns" replace />;
  if (tab === 'screens') return <AppScreens tabs={<ContentTabs />} />;
  if (tab === 'faqs') return <Faqs />;
  if (tab === 'legal' && id) return <LegalPageDetail id={id} />;
  if (tab === 'legal') return <LegalPages />;
  if (tab === 'banners' && id) return <BannerDetail id={id} />;
  return <Banners />;
}
