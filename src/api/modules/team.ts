/** Staff accounts, roles, permissions and customers (§8–§10). */
import type { Paginated, StaffMember } from '@/domain/types';
import { del, get, list, patch, post, put } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export interface Role {
  id: string;
  name: string;
  guard_name: string;
  is_built_in: boolean;
  staff_count?: number;
  permissions: { id: string; name: string; module: string }[];
}

export interface PermissionItem {
  id: string;
  name: string;
  guard_name: string;
  module: string;
}

export interface Customer {
  id: string;
  display_name: string | null;
  email: string | null;
  phone_masked: string | null;
  phone_verified: boolean;
  preferred_language: string;
  status: 'active' | 'suspended' | 'deletion_pending';
  requested_account_types: string[];
  marketing_opt_in: boolean;
  has_profile_image: boolean;
  active_devices?: number;
  created_at: string;
}

export interface TeamApi {
  staff(params?: { search?: string; status?: StaffMember['status']; page?: number; per_page?: number }): Promise<Paginated<StaffMember>>;
  staffMember(id: string): Promise<StaffMember>;
  createStaff(input: { username: string; full_name: string; email?: string | null; password?: string; password_confirmation?: string }): Promise<StaffMember>;
  updateStaff(id: string, input: { username?: string; full_name?: string; email?: string | null }): Promise<StaffMember>;
  suspendStaff(id: string, reason: string): Promise<StaffMember>;
  reactivateStaff(id: string, reason: string): Promise<StaffMember>;
  assignRoles(id: string, role_ids: string[], reason: string): Promise<StaffMember>;
  revokeSessions(id: string, reason: string): Promise<void>;
  resetMfa(id: string, reason: string): Promise<void>;
  resendInvitation(id: string): Promise<StaffMember>;
  roles(params?: { page?: number; per_page?: number }): Promise<Paginated<Role>>;
  role(id: string): Promise<Role>;
  createRole(input: { name: string; permission_ids?: string[] }): Promise<Role>;
  renameRole(id: string, name: string): Promise<Role>;
  deleteRole(id: string, reason: string): Promise<void>;
  assignPermissions(id: string, permission_ids: string[], reason: string): Promise<Role>;
  permissions(): Promise<{ items: PermissionItem[]; modules: Record<string, string[]> }>;
  customers(params?: { search?: string; status?: Customer['status']; page?: number; per_page?: number }): Promise<Paginated<Customer>>;
  customer(id: string): Promise<Customer>;
  suspendCustomer(id: string, reason: string): Promise<Customer>;
  reactivateCustomer(id: string, reason: string): Promise<Customer>;
  revealCustomerPhone(id: string, purpose: string): Promise<{ customer_id: string; phone: string }>;
}

const staffOf = async (p: Promise<{ staff: StaffMember }>) => (await p).staff;

export const teamHttp: TeamApi = {
  staff: (params) => list('/staff', params),
  staffMember: async (id) => (await get<{ staff: StaffMember }>(`/staff/${id}`)).staff,
  createStaff: (input) => staffOf(post('/staff', input)),
  updateStaff: (id, input) => staffOf(patch(`/staff/${id}`, input)),
  suspendStaff: (id, reason) => staffOf(post(`/staff/${id}/suspend`, { reason })),
  reactivateStaff: (id, reason) => staffOf(post(`/staff/${id}/reactivate`, { reason })),
  assignRoles: (id, role_ids, reason) => staffOf(put(`/staff/${id}/roles`, { role_ids, reason })),
  revokeSessions: async (id, reason) => { await post(`/staff/${id}/sessions/revoke`, { reason }); },
  resetMfa: async (id, reason) => { await post(`/staff/${id}/mfa/reset`, { reason }); },
  resendInvitation: (id) => staffOf(post(`/staff/${id}/invitation/resend`)),
  roles: (params) => list('/roles', params),
  role: async (id) => (await get<{ role: Role }>(`/roles/${id}`)).role,
  createRole: async (input) => (await post<{ role: Role }>('/roles', input)).role,
  renameRole: async (id, name) => (await patch<{ role: Role }>(`/roles/${id}`, { name })).role,
  deleteRole: async (id, reason) => { await del(`/roles/${id}`, { reason }); },
  assignPermissions: async (id, permission_ids, reason) => (await put<{ role: Role }>(`/roles/${id}/permissions`, { permission_ids, reason })).role,
  permissions: () => get('/permissions'),
  customers: (params) => list('/customers', params),
  customer: async (id) => (await get<{ customer: Customer }>(`/customers/${id}`)).customer,
  suspendCustomer: async (id, reason) => (await post<{ customer: Customer }>(`/customers/${id}/suspend`, { reason })).customer,
  reactivateCustomer: async (id, reason) => (await post<{ customer: Customer }>(`/customers/${id}/reactivate`, { reason })).customer,
  revealCustomerPhone: (id, purpose) => post(`/customers/${id}/phone/reveal`, { purpose }),
};

const missing = (): never => fail(404, 'NOT_FOUND');

export const teamMock: TeamApi = {
  staff: (p) => emptyPage(p?.page, p?.per_page, 'staff.view'),
  staffMember: async () => { authorize('staff.view'); await delay(); return missing(); },
  createStaff: async () => { authorize('staff.create'); await delay(); return missing(); },
  updateStaff: async () => { authorize('staff.update'); await delay(); return missing(); },
  suspendStaff: async () => { authorize('staff.suspend'); await delay(); return missing(); },
  reactivateStaff: async () => { authorize('staff.reactivate'); await delay(); return missing(); },
  assignRoles: async () => { authorize('staff.roles.assign'); await delay(); return missing(); },
  revokeSessions: async () => { authorize('staff.sessions.revoke'); await delay(); },
  resetMfa: async () => { authorize('staff.mfa.reset'); await delay(); },
  resendInvitation: async () => { authorize('staff.create'); await delay(); return missing(); },
  roles: (p) => emptyPage(p?.page, p?.per_page, 'roles.view'),
  role: async () => { authorize('roles.view'); await delay(); return missing(); },
  createRole: async () => { authorize('roles.manage'); await delay(); return missing(); },
  renameRole: async () => { authorize('roles.manage'); await delay(); return missing(); },
  deleteRole: async () => { authorize('roles.manage'); await delay(); },
  assignPermissions: async () => { authorize('roles.manage', 'permissions.assign'); await delay(); return missing(); },
  permissions: async () => { authorize('permissions.view'); await delay(); return { items: [], modules: {} }; },
  customers: (p) => emptyPage(p?.page, p?.per_page, 'customers.view'),
  customer: async () => { authorize('customers.view'); await delay(); return missing(); },
  suspendCustomer: async () => { authorize('customers.suspend'); await delay(); return missing(); },
  reactivateCustomer: async () => { authorize('customers.reactivate'); await delay(); return missing(); },
  revealCustomerPhone: async () => { authorize('customers.view', 'sensitive_data.reveal'); await delay(); return missing(); },
};
