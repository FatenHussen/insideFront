import { ApiError } from './errors';
import { adminPath } from './adminPath';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/sessionStore';
import type { Paginated } from '@/domain/types';

/**
 * Transport for the section modules (src/api/modules/*): one place that knows the
 * admin API's envelope, its four pagination shapes (DASHBOARD_API.md §4), multipart
 * uploads and protected file downloads.
 *
 * Same rules as http.ts: a Sanctum bearer token only (no cookies), and a 401 on the
 * access token ends the session so the route guard sends the user to /login.
 */

export type Query = Record<string, string | number | boolean | null | undefined | readonly (string | number)[]>;

export interface SendOptions {
  /** JSON body. */
  body?: unknown;
  /** Multipart body (file uploads). Booleans must already be "1"/"0" (Appendix C §14). */
  form?: FormData;
  query?: Query;
  /** Skip the stored access token (invitation accept, and any other public admin route). */
  anonymous?: boolean;
}

/** `?a=1&b=x&ids[]=1&ids[]=2`; undefined, null and '' are left out; booleans become 1/0. */
export function qs(query: Query = {}): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(query)) {
    if (value === undefined || value === null || value === '') continue;
    if (Array.isArray(value)) for (const v of value) params.append(`${key}[]`, String(v));
    else params.append(key, typeof value === 'boolean' ? (value ? '1' : '0') : String(value));
  }
  const s = params.toString();
  return s ? `?${s}` : '';
}

/** Sends one request under the admin API root; resolves only for a 2xx response. */
export async function send(method: string, path: string, { body, form, query, anonymous }: SendOptions = {}): Promise<Response> {
  const token = anonymous ? undefined : useSession.getState().token;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined && !form) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${env.apiBaseUrl}${path}${qs(query)}`, {
      method,
      headers,
      credentials: 'omit',
      body: form ?? (body === undefined ? undefined : JSON.stringify(body)),
    });
  } catch {
    throw ApiError.network();
  }

  if (!res.ok) {
    const json: unknown = await res.json().catch(() => null);
    const retryAfter = Number(res.headers.get('Retry-After')) || undefined;
    const error = ApiError.fromBody(res.status, json, retryAfter);
    if (error.isUnauthorized && !anonymous && useSession.getState().token) useSession.getState().end(error.code);
    throw error;
  }
  return res;
}

/** `data` of the success envelope `{ success, data, meta }` (null for 204). */
export async function call<T>(method: string, path: string, options?: SendOptions): Promise<T> {
  const res = await send(method, path, options);
  if (res.status === 204) return null as T;
  const json = (await res.json().catch(() => null)) as { data?: T } | null;
  return json?.data as T;
}

export const get = <T>(path: string, query?: Query) => call<T>('GET', path, { query });
export const post = <T>(path: string, body?: unknown) => call<T>('POST', path, { body: body ?? {} });
export const put = <T>(path: string, body?: unknown) => call<T>('PUT', path, { body: body ?? {} });
export const patch = <T>(path: string, body?: unknown) => call<T>('PATCH', path, { body: body ?? {} });
export const del = <T = void>(path: string, body?: unknown) => call<T>('DELETE', path, body === undefined ? {} : { body });
/** POST/PATCH multipart. Laravel only parses multipart on POST, so PATCH uploads go as POST + `_method`. */
export function upload<T>(method: 'POST' | 'PATCH' | 'PUT', path: string, form: FormData): Promise<T> {
  if (method !== 'POST') form.set('_method', method);
  return call<T>('POST', path, { form });
}

/** GET under the public API root (env.publicBaseUrl), without a token. */
export async function publicGet<T>(path: string): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.publicBaseUrl}${path}`, { headers: { Accept: 'application/json' }, credentials: 'omit' });
  } catch {
    throw ApiError.network();
  }
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) throw ApiError.fromBody(res.status, json);
  return (json as { data: T } | null)?.data as T;
}

/** Builds a FormData; booleans → "1"/"0", arrays → key[] entries, null/undefined skipped. */
export function formData(fields: Record<string, unknown>): FormData {
  const fd = new FormData();
  for (const [key, value] of Object.entries(fields)) {
    if (value === undefined || value === null) continue;
    if (value instanceof Blob) fd.append(key, value);
    else if (Array.isArray(value)) value.forEach((v) => fd.append(`${key}[]`, v instanceof Blob ? v : String(v)));
    else if (typeof value === 'boolean') fd.append(key, value ? '1' : '0');
    else if (typeof value === 'object') fd.append(key, JSON.stringify(value));
    else fd.append(key, String(value));
  }
  return fd;
}

/* ---------- Pagination (§4): four body shapes → one Paginated<T> ---------- */

type Meta = Paginated<unknown>['meta'];
const metaOf = (m: Partial<Meta> | undefined, count: number): Meta => ({
  current_page: m?.current_page ?? 1,
  last_page: m?.last_page ?? 1,
  per_page: m?.per_page ?? count,
  total: m?.total ?? count,
});

/**
 * Normalises a list body to Paginated<T>:
 * A `{ items: T[], pagination }` · C `{ items: { data, meta } }` · D `{ items: { data, current_page, … } }`
 * · unpaginated `{ items: T[] }` · or a bare array.
 */
export function toPaginated<T>(body: unknown): Paginated<T> {
  if (Array.isArray(body)) return { data: body as T[], meta: metaOf(undefined, body.length) };
  const b = (body ?? {}) as { items?: unknown; pagination?: Partial<Meta> };
  const items = b.items;
  if (Array.isArray(items)) return { data: items as T[], meta: metaOf(b.pagination, items.length) };
  if (items && typeof items === 'object') {
    const inner = items as { data?: T[]; meta?: Partial<Meta> } & Partial<Meta>;
    const data = inner.data ?? [];
    return { data, meta: metaOf(inner.meta ?? inner, data.length) };
  }
  return { data: [], meta: metaOf(undefined, 0) };
}

/** GET a paginated list (shapes A, C, D). */
export async function list<T>(path: string, query?: Query | object): Promise<Paginated<T>> {
  return toPaginated<T>(await get<unknown>(path, query as Query | undefined));
}

/** GET an unpaginated `{ items: T[] }` list. */
export async function items<T>(path: string, query?: Query): Promise<T[]> {
  return toPaginated<T>(await get<unknown>(path, query)).data;
}

/** GET a shape-B list: `data` is the array and the pagination sits in `meta.pagination`. */
export async function listB<T>(path: string, query?: Query): Promise<Paginated<T>> {
  const res = await send('GET', path, { query });
  const json = (await res.json().catch(() => null)) as { data?: T[]; meta?: { pagination?: Meta } } | null;
  const data = json?.data ?? [];
  return { data, meta: metaOf(json?.meta?.pagination, data.length) };
}

/* ---------- Protected files and exports ---------- */

/** A path under the admin root, or a URL the API handed out (re-rooted on env.apiBaseUrl). */
function pathOf(pathOrUrl: string): string {
  if (pathOrUrl.startsWith('/') && !pathOrUrl.startsWith('//')) return pathOrUrl.startsWith('/api/') ? adminPath(pathOrUrl) ?? pathOrUrl : pathOrUrl;
  const path = adminPath(pathOrUrl);
  if (path === null) throw ApiError.fromBody(400, null);
  return path;
}

/** A protected file (banner image, original photo, verification document…) as a Blob, sent with the bearer token. */
export async function blob(pathOrUrl: string): Promise<Blob> {
  return (await send('GET', pathOf(pathOrUrl))).blob();
}

export interface DownloadedFile {
  blob: Blob;
  filename: string;
  /** X-Export-Row-Count, when the server sends it. */
  rowCount?: number;
  /** X-Export-Truncated: the export hit the server's row cap. */
  truncated: boolean;
}

/** GET a file (CSV export, document) with its filename from Content-Disposition. */
export async function file(pathOrUrl: string, query?: Query, fallbackName = 'download'): Promise<DownloadedFile> {
  const res = await send('GET', pathOf(pathOrUrl), { query });
  const disposition = res.headers.get('Content-Disposition') ?? '';
  const star = /filename\*=(?:UTF-8'')?([^;]+)/i.exec(disposition)?.[1];
  const plain = /filename="?([^";]+)"?/i.exec(disposition)?.[1];
  const filename = star ? decodeURIComponent(star.replace(/"/g, '')) : plain ?? fallbackName;
  const rows = res.headers.get('X-Export-Row-Count');
  return {
    blob: await res.blob(),
    filename,
    rowCount: rows ? Number(rows) : undefined,
    truncated: ['1', 'true'].includes((res.headers.get('X-Export-Truncated') ?? '').toLowerCase()),
  };
}
