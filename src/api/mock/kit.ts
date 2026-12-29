/**
 * Helpers for the section-module mocks (src/api/modules/*). The mocks only need to make
 * every screen render and every action round-trip in demo mode (VITE_API_MODE=mock):
 * a handful of seeded rows, in-memory mutations, and the same error shapes as the API.
 */
import { ApiError } from '../errors';
import { can } from '@/domain/rbac';
import type { Paginated, StaffProfile } from '@/domain/types';
import { useSession } from '@/features/auth/sessionStore';
import { TEAM } from './seed';

export const delay = (ms = 200 + Math.random() * 250) => new Promise((r) => setTimeout(r, ms));

/** Throws exactly what the HTTP client would for the same API error body. */
export function fail(status: number, code: string, details: Record<string, string[]> = {}, message = ''): never {
  throw ApiError.fromBody(status, { error: { code, message, details } });
}

/** 422 VALIDATION_ERROR on one field. */
export const invalid = (field: string, message: string): never => fail(422, 'VALIDATION_ERROR', { [field]: [message] });

export const uuid = () => crypto.randomUUID();
export const now = () => new Date().toISOString();
export const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
export const daysAgo = (d: number) => hoursAgo(d * 24);
export const daysAhead = (d: number) => hoursAgo(-d * 24);
export const pick = <T>(arr: readonly T[], i: number) => arr[i % arr.length] as T;

/** The staff member behind the stored mock token ("mock.<staffId>.<random>"); 401 otherwise. */
export function currentStaff(): StaffProfile {
  const token = useSession.getState().token;
  const id = token?.startsWith('mock.') ? token.split('.')[1] : undefined;
  const staff = TEAM.find((m) => m.profile.id === id)?.profile;
  if (!staff) {
    if (token) useSession.getState().end('UNAUTHENTICATED');
    fail(401, 'UNAUTHENTICATED');
  }
  return staff;
}

/** 403 unless the current staff member holds any of `permissions`. */
export function authorize(...permissions: string[]): StaffProfile {
  const staff = currentStaff();
  if (permissions.length && !permissions.some((p) => can(staff.permissions, p))) fail(403, 'FORBIDDEN');
  return staff;
}

/** A brief staff reference `{ id, full_name }` for the demo team member at `i`. */
export const staffRef = (i: number) => {
  const p = pick(TEAM, i).profile;
  return { id: p.id, full_name: p.full_name, username: p.username };
};

export function paginate<T>(rows: readonly T[], page = 1, perPage = 20): Paginated<T> {
  const start = (page - 1) * perPage;
  return {
    data: structuredClone(rows.slice(start, start + perPage)) as T[],
    meta: { current_page: page, per_page: perPage, total: rows.length, last_page: Math.max(1, Math.ceil(rows.length / perPage)) },
  };
}

/** Finds by id or throws 404 NOT_FOUND. */
export function find<T extends { id: string | number }>(rows: readonly T[], id: string | number): T {
  const row = rows.find((r) => String(r.id) === String(id));
  if (!row) fail(404, 'NOT_FOUND');
  return row;
}

/** Case-insensitive "contains" over the given string fields. */
export function matches(row: object, search: string | undefined, fields: string[]): boolean {
  if (!search) return true;
  const q = search.trim().toLowerCase();
  return fields.some((f) => String((row as Record<string, unknown>)[f] ?? '').toLowerCase().includes(q));
}

/** Empty page after a permission check, for section mocks that have no seed rows yet. */
export async function emptyPage<T>(page = 1, perPage = 20, ...permissions: string[]): Promise<Paginated<T>> {
  authorize(...permissions);
  await delay();
  return paginate<T>([], page, perPage);
}

/** A tiny CSV file, for export endpoints. */
export function csv(filename: string, rows: (string | number | null)[][]) {
  const body = rows.map((r) => r.map((c) => `"${String(c ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
  return { blob: new Blob([`﻿${body}`], { type: 'text/csv' }), filename, rowCount: Math.max(0, rows.length - 1), truncated: false };
}

/** A placeholder image (SVG) for protected-image endpoints. */
export function placeholderImage(label: string, hue = 28): Blob {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="400"><rect width="100%" height="100%" fill="hsl(${hue} 70% 92%)"/><text x="50%" y="50%" text-anchor="middle" dominant-baseline="middle" font-family="sans-serif" font-size="42" fill="hsl(${hue} 50% 35%)">${label.replace(/[<&>]/g, '')}</text></svg>`;
  return new Blob([svg], { type: 'image/svg+xml' });
}
