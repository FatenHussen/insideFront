/**
 * Access control for the Inside team control panel.
 *
 * The API is the source of truth: what a staff member may see and do comes from
 * the permissions in GET /dashboard/capabilities (docs/DASHBOARD_API.md §5, §7.1),
 * never from a role name. The API enforces every permission again (403); the UI
 * only uses them to shape what is shown.
 */

/** A permission name as the API spells it, e.g. "listings.review". */
export type Permission = string;

/** Built-in roles (labels only; never used for access decisions). */
export const ROLES = ['admin', 'reviewer', 'follow_up', 'support', 'sales'] as const;

export function can(permissions: readonly string[] | undefined, permission: Permission): boolean {
  return permissions?.includes(permission) ?? false;
}

/** True if the staff member holds any of `required`; an empty list means "any signed-in staff". */
export function canAny(permissions: readonly string[] | undefined, required: readonly Permission[]): boolean {
  if (!permissions) return false;
  return required.length === 0 || required.some((p) => permissions.includes(p));
}
