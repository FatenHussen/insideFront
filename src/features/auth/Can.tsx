import type { ReactNode } from 'react';
import { Navigate } from 'react-router-dom';
import { ShieldOff } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { can, canAny, type Permission } from '@/domain/rbac';
import { useCurrentUser } from './sessionStore';
import { Empty } from '@/components/ui/States';

export function usePermission(permission: Permission) {
  return can(useCurrentUser()?.role, permission);
}

/** Inline guard: renders children only if the current role holds the permission. */
export function Can({ permission, children, fallback = null }: { permission: Permission; children: ReactNode; fallback?: ReactNode }) {
  return usePermission(permission) ? <>{children}</> : <>{fallback}</>;
}

/** Route guard: unauthenticated → login; authenticated but unauthorised → explicit 403 view. */
export function RequireAuth({ any, children }: { any?: readonly Permission[]; children: ReactNode }) {
  const user = useCurrentUser();
  const { t } = useTranslation();
  if (!user) return <Navigate to="/login" replace />;
  if (any && !canAny(user.role, any)) return <Empty message={t('common.forbidden')} icon={<ShieldOff className="size-6" />} className="flex-1" />;
  return <>{children}</>;
}
