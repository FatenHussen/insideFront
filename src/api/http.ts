import type { ApiClient } from './contract';
import { ApiError } from './errors';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/sessionStore';

/**
 * Thin fetch wrapper for the Laravel admin API.
 * Assumes Sanctum bearer tokens and Laravel's JSON error shape.
 */
async function request<T>(method: string, path: string, body?: unknown): Promise<T> {
  const token = useSession.getState().session?.token;
  const res = await fetch(`${env.apiBaseUrl}${path}`, {
    method,
    headers: {
      Accept: 'application/json',
      'Content-Type': 'application/json',
      'Accept-Language': document.documentElement.lang || 'ar',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });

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
