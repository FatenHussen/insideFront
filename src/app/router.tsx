import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy, Suspense, type ComponentType, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary, RouteError } from '@/components/ErrorBoundary';
import { LoginPage } from '@/features/auth/LoginPage';
import { AcceptInvitationPage } from '@/features/auth/AcceptInvitationPage';
import { RequireAuth } from '@/features/auth/Can';
import { usePermissions, useSession } from '@/features/auth/sessionStore';
import { Loading } from '@/components/ui/States';
import { ALL_NAV_ITEMS, canSeeNav } from './navigation';

// Route-level code splitting: a Reviewer never downloads the overview bundle.
const page = <K extends string>(load: () => Promise<Record<K, ComponentType>>, name: K) =>
  lazy(() => load().then((m) => ({ default: m[name] })));

const KpiPage = page(() => import('@/features/dashboard/KpiPage'), 'KpiPage');
const ReviewPage = page(() => import('@/features/review/ReviewPage'), 'ReviewPage');
const ListingsPage = page(() => import('@/features/listings/ListingsPage'), 'ListingsPage');
const RequestsPage = page(() => import('@/features/requests/RequestsPage'), 'RequestsPage');
const InquiriesPage = page(() => import('@/features/inquiries/InquiriesPage'), 'InquiriesPage');
const ServicesPage = page(() => import('@/features/services/ServicesPage'), 'ServicesPage');
const OfficesPage = page(() => import('@/features/offices/OfficesPage'), 'OfficesPage');
const FinancePage = page(() => import('@/features/finance/FinancePage'), 'FinancePage');
const InvestmentPage = page(() => import('@/features/investment/InvestmentPage'), 'InvestmentPage');
const ContentPage = page(() => import('@/features/content/ContentPage'), 'ContentPage');
const SettingsPage = page(() => import('@/features/settings/SettingsPage'), 'SettingsPage');
const TeamPage = page(() => import('@/features/team/TeamPage'), 'TeamPage');
const AuditPage = page(() => import('@/features/audit/AuditPage'), 'AuditPage');

const guarded = (key: string, el: ReactNode) => (
  <RequireAuth nav={key}><Suspense fallback={<Loading />}>{el}</Suspense></RequireAuth>
);

/** Land each staff member on the first section they may open. */
function Home() {
  const permissions = usePermissions();
  const capabilities = useSession((s) => s.capabilities);
  const first = ALL_NAV_ITEMS.find((i) => !i.everyone && canSeeNav(i, capabilities, permissions)) ?? ALL_NAV_ITEMS.find((i) => canSeeNav(i, capabilities, permissions));
  return <Navigate to={first?.path ?? '/login'} replace />;
}

export const router = createBrowserRouter([
  { path: '/login', element: <ErrorBoundary><LoginPage /></ErrorBoundary>, errorElement: <RouteError /> },
  { path: '/accept-invitation', element: <ErrorBoundary><AcceptInvitationPage /></ErrorBoundary>, errorElement: <RouteError /> },
  {
    element: <RequireAuth><AppShell /></RequireAuth>,
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Home /> },
          { path: 'kpis/*', element: guarded('kpis', <KpiPage />) },
          { path: 'review/:queue?/:id?', element: guarded('review', <ReviewPage />) },
          // Pages below own their sub-paths: read them with useParams()['*'] or nested <Routes>.
          { path: 'listings/*', element: guarded('listings', <ListingsPage />) },
          { path: 'requests/:scope?/:id?', element: guarded('requests', <RequestsPage />) },
          { path: 'inquiries/*', element: guarded('inquiries', <InquiriesPage />) },
          { path: 'services/*', element: guarded('services', <ServicesPage />) },
          { path: 'offices/:tab?/*', element: guarded('offices', <OfficesPage />) },
          { path: 'finance/*', element: guarded('finance', <FinancePage />) },
          { path: 'investment/*', element: guarded('investment', <InvestmentPage />) },
          { path: 'content/*', element: guarded('content', <ContentPage />) },
          { path: 'settings/*', element: guarded('settings', <SettingsPage />) },
          { path: 'team/*', element: guarded('team', <TeamPage />) },
          { path: 'audit/:kind?', element: guarded('audit', <AuditPage />) },
          { path: '*', element: <Home /> },
        ],
      },
    ],
  },
]);
