import { Navigate, useParams } from 'react-router-dom';
import { can } from '@/domain/rbac';
import { usePermissions } from '@/features/auth/sessionStore';
import { StaffDetail, StaffIndex } from './StaffPages';
import { PermissionCatalog, RoleDetail, Roles } from './RolePages';
import { CustomerDetail, Customers } from './CustomerPages';

/**
 * Team & customers (§8–§10): staff accounts, roles and the permission catalog, customers.
 * Routes: /team · /team/staff/:id · /team/roles[/:id] · /team/permissions · /team/customers[/:id]
 */
export function TeamPage() {
  const permissions = usePermissions();
  const [tab, id] = (useParams()['*'] ?? '').split('/');
  if (tab === 'roles') return id ? <RoleDetail id={id} /> : <Roles />;
  if (tab === 'permissions') return <PermissionCatalog />;
  if (tab === 'customers') return id ? <CustomerDetail id={id} /> : <Customers />;
  if (tab === 'staff' && id) return <StaffDetail id={id} />;
  // Land on the first tab this staff member may open.
  if (!can(permissions, 'staff.view')) {
    if (can(permissions, 'roles.view')) return <Navigate to="/team/roles" replace />;
    if (can(permissions, 'permissions.view')) return <Navigate to="/team/permissions" replace />;
    if (can(permissions, 'customers.view')) return <Navigate to="/team/customers" replace />;
  }
  return <StaffIndex />;
}
