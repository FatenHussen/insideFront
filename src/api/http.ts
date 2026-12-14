import type { ApiClient } from './contract';
import { ApiError } from './errors';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/sessionStore';

/**
 * Thin fetch wrapper for the Laravel admin API.
 *
 * The API treats this dashboard as a stateful Sanctum SPA: it authenticates
 * with the session cookie and requires CSRF protection on every state-changing
 * request. So we always send cookies, prime the XSRF-TOKEN cookie from
 * /sanctum/csrf-cookie, and echo it back in the X-XSRF-TOKEN header.
 */
const apiOrigin = new URL(env.apiBaseUrl, window.location.origin).origin;
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function readXsrfCookie(): string | undefined {
  const match = document.cookie.match(/(?:^|;\s*)XSRF-TOKEN=([^;]*)/);
  const value = match?.[1];
  return value ? decodeURIComponent(value) : undefined;
}

let csrfPrime: Promise<void> | null = null;
function primeCsrfCookie(force = false): Promise<void> {
  if (force) csrfPrime = null;
  csrfPrime ??= fetch(`${apiOrigin}/sanctum/csrf-cookie`, {
    credentials: 'include',
    headers: { Accept: 'application/json' },
  }).then(
    () => undefined,
    (e) => {
      csrfPrime = null;
      throw e;
    },
  );
  return csrfPrime;
}

async function request<T>(method: string, path: string, body?: unknown, retried = false): Promise<T> {
  const unsafe = !SAFE_METHODS.has(method);
  if (unsafe && !readXsrfCookie()) await primeCsrfCookie();

  const token = useSession.getState().session?.token;
  const xsrf = unsafe ? readXsrfCookie() : undefined;
  const res = await fetch(`${env.apiBaseUrl}${path}`, {
    method,
    credentials: 'include',
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'X-Requested-With': 'XMLHttpRequest',
      'Accept-Language': document.documentElement.lang || 'ar',
      ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

  // Expired/rotated CSRF token (e.g. after login regenerates the session): refresh once and retry.
  if (res.status === 419 && unsafe && !retried) {
    await primeCsrfCookie(true);
    return request<T>(method, path, body, true);
  }

  if (res.status === 204) return undefined as T;
  const json: unknown = await res.json().catch(() => null);
  if (!res.ok) {
    const err = ApiError.fromBody(res.status, json);
    if (err.isUnauthorized) useSession.getState().clear();
    throw err;
  }
  return json as T;
}

const qs = (o: Record<string, unknown>) =>
  '?' + new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)])).toString();

export const httpClient: ApiClient = {
  auth: {
    login: (email, password) => request('POST', '/auth/login', { email, password }),
    verify: (challengeId, code) => request('POST', '/auth/2fa', { challenge_id: challengeId, code }),
    me: () => request('GET', '/auth/me'),
    logout: () => request('POST', '/auth/logout'),
  },
  kpis: { summary: (period) => request('GET', `/kpis${qs({ period })}`) },
  review: {
    counts: () => request('GET', '/review/counts'),
    list: (queue, page = 1) => request('GET', `/review/${queue}${qs({ page })}`),
    lock: (id) => request('POST', `/review/items/${id}/lock`),
    release: (id) => request('DELETE', `/review/items/${id}/lock`),
    decide: (id, decision, reason) => request('POST', `/review/items/${id}/decision`, { decision, reason }),
  },
  requests: {
    list: (p) => request('GET', `/requests${qs(p)}`),
    get: (id) => request('GET', `/requests/${id}`),
    matches: (id) => request('GET', `/requests/${id}/matches`),
    act: (id, action, payload) => request('POST', `/requests/${id}/actions/${action}`, payload ?? {}),
    assignees: () => request('GET', '/team?role=followup'),
  },
  pii: { revealPhone: (s) => request('POST', '/pii/phone-reveals', s) },
  audit: { list: (p) => request('GET', `/audit${qs(p)}`) },
};
