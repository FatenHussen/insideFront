import { createBrowserRouter, Navigate } from 'react-router-dom';
import { lazy, Suspense, type ReactNode } from 'react';
import { AppShell } from '@/components/layout/AppShell';
import { ErrorBoundary, RouteError } from '@/components/ErrorBoundary';
import { LoginPage } from '@/features/auth/LoginPage';
import { RequireAuth } from '@/features/auth/Can';
import { usePermissions } from '@/features/auth/sessionStore';
import { canAny } from '@/domain/rbac';
import { Loading } from '@/components/ui/States';
import { ALL_NAV_ITEMS } from './navigation';
import { PlannedSection } from '@/features/placeholder/PlannedSection';

// Route-level code splitting: a Reviewer never downloads the overview bundle.
const KpiPage = lazy(() => import('@/features/dashboard/KpiPage').then((m) => ({ default: m.KpiPage })));
const ReviewPage = lazy(() => import('@/features/review/ReviewPage').then((m) => ({ default: m.ReviewPage })));
const RequestsPage = lazy(() => import('@/features/requests/RequestsPage').then((m) => ({ default: m.RequestsPage })));
const AuditPage = lazy(() => import('@/features/audit/AuditPage').then((m) => ({ default: m.AuditPage })));

const nav = (key: string) => ALL_NAV_ITEMS.find((i) => i.key === key)!;
const guarded = (key: string, el: ReactNode) => (
  <RequireAuth any={nav(key).any}><Suspense fallback={<Loading />}>{el}</Suspense></RequireAuth>
);

/** Land each staff member on the first section their permissions open. */
function Home() {
  const permissions = usePermissions();
  const first = ALL_NAV_ITEMS.find((i) => i.ready && canAny(permissions, i.any)) ?? ALL_NAV_ITEMS.find((i) => canAny(permissions, i.any));
  return <Navigate to={first?.path ?? '/login'} replace />;
}

const planned = ALL_NAV_ITEMS.filter((i) => !i.ready).map((i) => ({ path: i.path.slice(1), element: guarded(i.key, <PlannedSection item={i} />) }));

export const router = createBrowserRouter([
  { path: '/login', element: <ErrorBoundary><LoginPage /></ErrorBoundary>, errorElement: <RouteError /> },
  {
    element: <RequireAuth><AppShell /></RequireAuth>,
    errorElement: <RouteError />,
    children: [
      {
        errorElement: <RouteError />,
        children: [
          { index: true, element: <Home /> },
          { path: 'kpis', element: guarded('kpis', <KpiPage />) },
          { path: 'review/:queue?/:id?', element: guarded('review', <ReviewPage />) },
          { path: 'requests/:scope?/:id?', element: guarded('requests', <RequestsPage />) },
          { path: 'audit/:kind?', element: guarded('audit', <AuditPage />) },
          ...planned,
          { path: '*', element: <Home /> },
        ],
      },
    ],
  },
]);
