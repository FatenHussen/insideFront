import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ShieldOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { api } from '@/api';
import { can, canAny, type Permission } from '@/domain/rbac';
import { canSeeNav, navItem } from '@/app/navigation';
import { usePermissions, useSession } from './sessionStore';
import { Empty, ErrorState, Loading } from '@/components/ui/States';

export function usePermission(permission: Permission) {
  return can(usePermissions(), permission);
}

/** Inline guard: renders children only if the staff member holds the permission. */
export function Can({ permission, children, fallback = null }: { permission: Permission; children: ReactNode; fallback?: ReactNode }) {
  return usePermission(permission) ? <>{children}</> : <>{fallback}</>;
}

/**
 * Route guard: no token → /login; a token not yet loaded → GET /auth/me + /dashboard/capabilities
 * (a 401 there ends the session, which lands back here and redirects); signed in but without
 * the section's permission → explicit 403 view.
 */
export function RequireAuth({ any, nav, children }: { any?: readonly Permission[]; nav?: string; children: ReactNode }) {
  const token = useSession((s) => s.token);
  const loaded = useSession((s) => !!s.staff && !!s.capabilities);
  const capabilities = useSession((s) => s.capabilities);
  const permissions = usePermissions();
  const { t } = useTranslation();
  if (!token) return <Navigate to="/login" replace />;
  if (!loaded) return <SessionLoader />;
  const allowed = (!any || canAny(permissions, any)) && (!nav || canSeeNav(navItem(nav), capabilities, permissions));
  if (!allowed) return <Empty message={t('common.forbidden')} icon={<ShieldOff className="size-6" />} className="flex-1" />;
  return <>{children}</>;
}

function SessionLoader() {
  const token = useSession((s) => s.token);
  const load = useSession((s) => s.load);
  const q = useQuery({
    queryKey: ['session', token],
    queryFn: async () => {
      const [staff, capabilities] = await Promise.all([api.auth.me(), api.dashboard.capabilities()]);
      load(staff, capabilities);
      return staff.id;
    },
    retry: false,
    gcTime: 0,
    refetchOnWindowFocus: false,
  });
  if (q.isError) return <div className="grid min-h-dvh place-items-center"><ErrorState error={q.error} onRetry={() => q.refetch()} /></div>;
  return <div className="grid min-h-dvh place-items-center"><Loading /></div>;
}
