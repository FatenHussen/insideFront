/** Staff accounts, roles, permissions and customers (§8–§10). */
import type { Paginated, StaffMember } from '@/domain/types';
import { del, get, list, patch, post, put } from '../transport';
import { authorize, currentStaff, daysAgo, delay, fail, find, hoursAgo, invalid, matches, now, paginate, uuid } from '../mock/kit';
import { ROLE_PERMISSIONS, TEAM } from '../mock/seed';
import { ALL_PERMISSIONS, SECTION_CATALOG } from '../mock/sections';

export interface Role {
  id: string;
  name: string;
  guard_name: string;
  is_built_in: boolean;
  /** List and show only; create/rename/assign responses leave it out (§9). */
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
  suspended_at?: string | null;
  /** The text the customer sees on the suspended-account screen (§10.3). */
  suspension_user_message?: string | null;
  requested_account_types: string[];
  marketing_opt_in: boolean;
  has_profile_image: boolean;
  /** List and show only. */
  active_devices?: number;
  created_at: string;
}

export interface CreateStaffInput {
  username: string;
  full_name: string;
  /** Required without a password (invitation), optional with one. */
  email?: string | null;
  password?: string;
  password_confirmation?: string;
}

export interface TeamApi {
  staff(params?: { search?: string; status?: StaffMember['status']; page?: number; per_page?: number }): Promise<Paginated<StaffMember>>;
  staffMember(id: string): Promise<StaffMember>;
  createStaff(input: CreateStaffInput): Promise<StaffMember>;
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
  /** `user_message` (3–500) is what the customer sees; `reason` stays internal. */
  suspendCustomer(id: string, reason: string, user_message?: string): Promise<Customer>;
  reactivateCustomer(id: string, reason: string): Promise<Customer>;
  revealCustomerPhone(id: string, purpose: string): Promise<{ customer_id: string; phone: string }>;
}

const staffOf = async (p: Promise<{ staff: StaffMember }>) => (await p).staff;
const customerOf = async (p: Promise<{ customer: Customer }>) => (await p).customer;

export const teamHttp: TeamApi = {
  staff: (params) => list('/staff', params),
  staffMember: (id) => staffOf(get(`/staff/${id}`)),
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
  customer: (id) => customerOf(get(`/customers/${id}`)),
  suspendCustomer: (id, reason, user_message) => customerOf(post(`/customers/${id}/suspend`, { reason, ...(user_message ? { user_message } : {}) })),
  reactivateCustomer: (id, reason) => customerOf(post(`/customers/${id}/reactivate`, { reason })),
  revealCustomerPhone: (id, purpose) => post(`/customers/${id}/phone/reveal`, { purpose }),
};

/* ---------------------------------------------------------------- Mock (demo mode) */

/** Module of a permission as the backend groups them (§5.1). */
function moduleOf(name: string): string {
  const prefixes: [string, string][] = [
    ['staff.', 'AccessControl'], ['roles.', 'AccessControl'], ['permissions.', 'AccessControl'],
    ['customers.', 'Identity'], ['sensitive_data.', 'Identity'], ['organizations.capabilities', 'Organizations'],
    ['organizations.', 'Organizations'], ['catalog.', 'Catalog'], ['packages.', 'Subscriptions'], ['subscriptions.', 'Subscriptions'],
    ['discounts.', 'Subscriptions'], ['promotions.', 'Subscriptions'], ['social_publications.', 'Subscriptions'],
    ['settings.', 'Settings'], ['exchange_rates.', 'Settings'], ['audit.', 'Audit'],
  ];
  const hit = prefixes.find(([p]) => name.startsWith(p));
  if (hit) return hit[1];
  return Object.values(SECTION_CATALOG).find((s) => [...s.view, ...Object.values(s.actions).flat()].includes(name))?.module ?? 'Other';
}

const PERMISSIONS: PermissionItem[] = ALL_PERMISSIONS.map((name, i) => ({
  id: `00000000-0000-4000-9000-${String(i + 1).padStart(12, '0')}`, name, guard_name: 'staff', module: moduleOf(name),
}));
const permRef = (name: string) => {
  const p = PERMISSIONS.find((x) => x.name === name);
  return p ? { id: p.id, name: p.name, module: p.module } : null;
};

interface MockRole { id: string; name: string; is_built_in: boolean; permissions: string[] }
interface MockStaff extends Omit<StaffMember, 'roles' | 'permissions'> { roleIds: string[] }

const db = (() => {
  const roles: MockRole[] = Object.entries(ROLE_PERMISSIONS).map(([name, perms], i) => ({
    id: `00000000-0000-4000-a000-${String(i + 1).padStart(12, '0')}`, name, is_built_in: true, permissions: [...perms],
  }));
  const roleByName = (n: string) => roles.find((r) => r.name === n)!;
  const staff: MockStaff[] = TEAM.map(({ profile }, i) => ({
    id: profile.id, username: profile.username, full_name: profile.full_name, email: profile.email, status: profile.status,
    mfa_enabled: profile.mfa_enrolled, last_login_at: profile.mfa_enrolled ? hoursAgo(i * 7 + 1) : null, created_at: daysAgo(40 - i),
    invitation: null, roleIds: profile.roles.map((r) => roleByName(r)?.id).filter(Boolean),
  }));
  staff.push({
    id: uuid(), username: 'nour.k', full_name: 'نور كيالي', email: 'nour.k@inside.sy', status: 'invited', mfa_enabled: false,
    last_login_at: null, created_at: daysAgo(1), roleIds: [], invitation: { status: 'pending', sent_at: daysAgo(1), expires_at: daysAgo(-2) },
  });
  const names = ['أحمد المصري', 'ريم سليمان', null, 'خالد العلي', 'سلمى بركات', 'يزن طرابيشي', 'دانة الأحمد', null, 'عمر الشامي', 'هالة زين'];
  const customers: (Customer & { phone: string })[] = names.map((display_name, i) => ({
    id: `00000000-0000-4000-b000-${String(i + 1).padStart(12, '0')}`,
    display_name, email: i % 3 === 0 ? null : `customer${i + 1}@mail.sy`,
    phone: `+9639${String(33100000 + i * 7919).padStart(8, '0')}`, phone_masked: `+963*******${String(10 + i * 7).slice(-2)}`,
    phone_verified: true, preferred_language: i % 4 === 0 ? 'en' : 'ar',
    status: i === 3 ? 'suspended' : i === 7 ? 'deletion_pending' : 'active',
    suspended_at: i === 3 ? daysAgo(3) : null, suspension_user_message: i === 3 ? 'أُوقف حسابك مؤقتاً لمراجعة إعلانات مكررة.' : null,
    requested_account_types: i % 4 === 1 ? ['office'] : ['owner'], marketing_opt_in: i % 2 === 0, has_profile_image: i % 3 !== 2,
    active_devices: i === 3 ? 0 : 1 + (i % 2), created_at: daysAgo(60 - i * 4),
  }));
  return { roles, staff, customers };
})();

const roleOut = (r: MockRole, withCount = true): Role => ({
  id: r.id, name: r.name, guard_name: 'staff', is_built_in: r.is_built_in,
  ...(withCount ? { staff_count: db.staff.filter((s) => s.roleIds.includes(r.id)).length } : {}),
  permissions: r.permissions.map(permRef).filter((p): p is NonNullable<typeof p> => !!p),
});

const staffOut = (s: MockStaff): StaffMember => {
  const roles = db.roles.filter((r) => s.roleIds.includes(r.id));
  const { roleIds: _ignored, ...rest } = s;
  return structuredClone({
    ...rest, roles: roles.map((r) => ({ id: r.id, name: r.name })),
    permissions: [...new Set(roles.flatMap((r) => r.permissions))].sort(),
  });
};

const customerOut = (c: Customer & { phone: string }): Customer => {
  const { phone: _ignored, ...rest } = c;
  return structuredClone(rest);
};

/** Self-management is refused (§5.3). */
function notSelf(id: string) {
  if (currentStaff().id === id) fail(403, 'FORBIDDEN', {}, 'You cannot manage your own account.');
}
function reasonOk(reason: string | undefined, field = 'reason', min = 3, max = 1000) {
  const n = reason?.trim().length ?? 0;
  if (n < min || n > max) invalid(field, `The ${field} must be between ${min} and ${max} characters.`);
}
const staffRow = (id: string) => find(db.staff, id);

export const teamMock: TeamApi = {
  async staff(p) {
    authorize('staff.view');
    await delay();
    const rows = db.staff
      .filter((s) => (!p?.status || s.status === p.status) && matches(s, p?.search, ['username', 'full_name']))
      .sort((a, b) => a.username.localeCompare(b.username))
      .map(staffOut);
    return paginate(rows, p?.page, p?.per_page ?? 20);
  },
  async staffMember(id) { authorize('staff.view'); await delay(); return staffOut(staffRow(id)); },
  async createStaff(input) {
    authorize('staff.create');
    await delay();
    const username = input.username.trim().toLowerCase();
    if (!/^[a-zA-Z0-9_.-]{3,100}$/.test(username)) invalid('username', 'Use 3–100 letters, digits, dots, dashes or underscores.');
    if (db.staff.some((s) => s.username === username)) invalid('username', 'The username has already been taken.');
    if (!input.full_name?.trim()) invalid('full_name', 'The full name field is required.');
    if (!input.password && !input.email) invalid('email', 'The email field is required when no password is given.');
    if (input.password && input.password !== input.password_confirmation) invalid('password', 'The password confirmation does not match.');
    const row: MockStaff = {
      id: uuid(), username, full_name: input.full_name.trim(), email: input.email?.trim().toLowerCase() || null,
      status: input.password ? 'active' : 'invited', mfa_enabled: false, last_login_at: null, created_at: now(), roleIds: [],
      invitation: input.password ? null : { status: 'pending', sent_at: now(), expires_at: new Date(Date.now() + 72 * 3_600_000).toISOString() },
    };
    db.staff.push(row);
    return staffOut(row);
  },
  async updateStaff(id, input) {
    authorize('staff.update');
    await delay();
    const row = staffRow(id);
    if (input.username !== undefined) {
      const u = input.username.trim().toLowerCase();
      if (db.staff.some((s) => s.id !== id && s.username === u)) invalid('username', 'The username has already been taken.');
      row.username = u;
    }
    if (input.full_name !== undefined) row.full_name = input.full_name.trim();
    if (input.email !== undefined) {
      if (row.status === 'invited' && !input.email) invalid('email', 'An invited account needs an email.');
      if (row.status === 'invited' && input.email !== row.email && row.invitation) row.invitation = { ...row.invitation, status: 'revoked' };
      row.email = input.email?.trim().toLowerCase() || null;
    }
    return staffOut(row);
  },
  async suspendStaff(id, reason) {
    authorize('staff.suspend'); notSelf(id); reasonOk(reason);
    await delay();
    const row = staffRow(id);
    if (row.status === 'invited' && row.invitation) row.invitation = { ...row.invitation, status: 'revoked' };
    row.status = 'suspended';
    return staffOut(row);
  },
  async reactivateStaff(id, reason) {
    authorize('staff.reactivate'); notSelf(id); reasonOk(reason);
    await delay();
    const row = staffRow(id);
    if (row.status === 'suspended') row.status = row.invitation && row.invitation.status !== 'accepted' ? 'invited' : 'active';
    return staffOut(row);
  },
  async assignRoles(id, role_ids, reason) {
    authorize('staff.roles.assign'); notSelf(id); reasonOk(reason);
    await delay();
    const row = staffRow(id);
    if (role_ids.some((r) => !db.roles.some((x) => x.id === r))) invalid('role_ids', 'One of the selected roles is invalid.');
    row.roleIds = [...role_ids];
    return staffOut(row);
  },
  async revokeSessions(id, reason) { authorize('staff.sessions.revoke'); notSelf(id); reasonOk(reason); await delay(); staffRow(id); },
  async resetMfa(id, reason) {
    authorize('staff.mfa.reset'); notSelf(id); reasonOk(reason);
    await delay();
    staffRow(id).mfa_enabled = false;
  },
  async resendInvitation(id) {
    authorize('staff.create');
    await delay();
    const row = staffRow(id);
    if (row.status !== 'invited') fail(409, 'STAFF_INVITATION_NOT_PENDING');
    row.invitation = { status: 'pending', sent_at: now(), expires_at: new Date(Date.now() + 72 * 3_600_000).toISOString() };
    return staffOut(row);
  },
  async roles(p) {
    authorize('roles.view');
    await delay();
    return paginate([...db.roles].sort((a, b) => a.name.localeCompare(b.name)).map((r) => roleOut(r)), p?.page, p?.per_page ?? 20);
  },
  async role(id) { authorize('roles.view'); await delay(); return roleOut(find(db.roles, id)); },
  async createRole(input) {
    authorize('roles.manage');
    if (input.permission_ids?.length) authorize('permissions.assign');
    await delay();
    if (!/^[a-z][a-z0-9_]{2,99}$/.test(input.name)) invalid('name', 'Use 3–100 lowercase letters, digits or underscores, starting with a letter.');
    if (db.roles.some((r) => r.name === input.name)) invalid('name', 'The name has already been taken.');
    const mine = currentStaff().permissions;
    const names = (input.permission_ids ?? []).map((pid) => PERMISSIONS.find((p) => p.id === pid)?.name ?? invalid('permission_ids', 'Unknown permission.'));
    if (names.some((n) => !mine.includes(n))) fail(403, 'FORBIDDEN');
    const row: MockRole = { id: uuid(), name: input.name, is_built_in: false, permissions: names };
    db.roles.push(row);
    return roleOut(row, false);
  },
  async renameRole(id, name) {
    authorize('roles.manage');
    await delay();
    const row = find(db.roles, id);
    if (row.is_built_in) invalid('name', 'Built-in roles cannot be renamed.');
    if (!/^[a-z][a-z0-9_]{2,99}$/.test(name)) invalid('name', 'Use 3–100 lowercase letters, digits or underscores, starting with a letter.');
    if (db.roles.some((r) => r.id !== id && r.name === name)) invalid('name', 'The name has already been taken.');
    row.name = name;
    return roleOut(row, false);
  },
  async deleteRole(id, reason) {
    authorize('roles.manage'); reasonOk(reason);
    await delay();
    const row = find(db.roles, id);
    if (row.is_built_in) invalid('name', 'Built-in roles cannot be deleted.');
    if (db.staff.some((s) => s.roleIds.includes(id))) invalid('role', 'The role is assigned to staff members.');
    db.roles.splice(db.roles.indexOf(row), 1);
  },
  async assignPermissions(id, permission_ids, reason) {
    authorize('roles.manage'); authorize('permissions.assign'); reasonOk(reason);
    await delay();
    const row = find(db.roles, id);
    if (row.name === 'admin') invalid('role', 'The protected admin role cannot be changed.');
    const mine = currentStaff().permissions;
    const names = permission_ids.map((pid) => PERMISSIONS.find((p) => p.id === pid)?.name ?? invalid('permission_ids', 'Unknown permission.'));
    if (names.some((n) => !mine.includes(n)) || row.permissions.some((n) => !mine.includes(n))) fail(403, 'FORBIDDEN');
    row.permissions = names;
    return roleOut(row, false);
  },
  async permissions() {
    authorize('permissions.view');
    await delay();
    const modules: Record<string, string[]> = {};
    for (const p of PERMISSIONS) (modules[p.module] ??= []).push(p.id);
    return { items: structuredClone(PERMISSIONS), modules };
  },
  async customers(p) {
    authorize('customers.view');
    await delay();
    const term = p?.search?.trim();
    const rows = db.customers
      .filter((c) => (!p?.status || c.status === p.status) && (!term || matches(c, term, ['display_name', 'email']) || c.phone === term))
      .sort((a, b) => b.created_at.localeCompare(a.created_at))
      .map(customerOut);
    return paginate(rows, p?.page, p?.per_page ?? 20);
  },
  async customer(id) { authorize('customers.view'); await delay(); return customerOut(find(db.customers, id)); },
  async suspendCustomer(id, reason, user_message) {
    authorize('customers.suspend'); reasonOk(reason);
    if (user_message !== undefined) reasonOk(user_message, 'user_message', 3, 500);
    await delay();
    const row = find(db.customers, id);
    if (row.status !== 'active') fail(409, 'CUSTOMER_NOT_ACTIVE');
    Object.assign(row, { status: 'suspended', suspended_at: now(), suspension_user_message: user_message ?? null, active_devices: 0 });
    const { active_devices: _ignored, ...out } = customerOut(row);
    return out;
  },
  async reactivateCustomer(id, reason) {
    authorize('customers.reactivate'); reasonOk(reason);
    await delay();
    const row = find(db.customers, id);
    if (row.status !== 'suspended') fail(409, 'CUSTOMER_NOT_SUSPENDED');
    Object.assign(row, { status: 'active', suspended_at: null, suspension_user_message: null });
    const { active_devices: _ignored, ...out } = customerOut(row);
    return out;
  },
  async revealCustomerPhone(id, purpose) {
    authorize('customers.view');
    authorize('sensitive_data.reveal');
    reasonOk(purpose, 'purpose', 3, 500);
    await delay();
    return { customer_id: id, phone: find(db.customers, id).phone };
  },
};
