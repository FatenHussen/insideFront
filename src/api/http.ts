import type { ApiClient } from './contract';
import { ApiError } from './errors';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/sessionStore';
import type {
  AccessGrant, Capabilities, DuplicateCandidate, ListingReport, OfficeVerificationDetail, OfficeVerificationItem,
  OverviewMetrics, Paginated, RejectionReason, ReviewClaim, ReviewQueue, ReviewTask, ReviewTaskDetail, StaffProfile,
} from '@/domain/types';

/**
 * Fetch wrapper for the Laravel admin API (docs/DASHBOARD_API.md).
 *
 * Authentication is a Sanctum bearer token only: no cookies, no CSRF. Every request
 * sends `Authorization: Bearer <token>` — the challenge token for the MFA steps, the
 * access token for everything else. A 401 on the access token (UNAUTHENTICATED or
 * TOKEN_EXPIRED) ends the session: the token is dropped and the route guard sends
 * the user to /login.
 */

/** Success body: { success: true, data, meta }. */
interface Envelope<T> { success: boolean; data: T }

interface RequestOptions {
  body?: unknown;
  /** Send this token instead of the stored access token (the MFA challenge token). */
  bearer?: string;
}

async function request<T>(method: string, path: string, { body, bearer }: RequestOptions = {}): Promise<T> {
  const token = bearer ?? useSession.getState().token;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${env.apiBaseUrl}${path}`, {
      method,
      headers,
      credentials: 'omit',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw ApiError.network();
  }

  const json: unknown = res.status === 204 ? null : await res.json().catch(() => null);
  if (!res.ok) {
    const retryAfter = Number(res.headers.get('Retry-After')) || undefined;
    const error = ApiError.fromBody(res.status, json, retryAfter);
    // MFA steps carry their own challenge token: their 401 is handled on the login form.
    if (error.isUnauthorized && bearer === undefined && useSession.getState().token) useSession.getState().end(error.code);
    throw error;
  }
  return (json as Envelope<T> | null)?.data as T;
}

/** Pagination shape A: { items, pagination } → Paginated. */
interface PageA<T> { items: T[]; pagination: Paginated<T>['meta'] }
const toPage = <T,>(page: PageA<T>): Paginated<T> => ({ data: page.items, meta: page.pagination });

const qs = (o: Record<string, unknown>) => {
  const params = new URLSearchParams(Object.entries(o).filter(([, v]) => v !== undefined).map(([k, v]) => [k, String(v)]));
  const s = params.toString();
  return s ? `?${s}` : '';
};

interface GrantBody { token: string; token_type: 'Bearer'; expires_at: string | null; staff: StaffProfile; recovery_codes?: string[] }
const toGrant = (g: GrantBody): AccessGrant => ({ token: g.token, expiresAt: g.expires_at, staff: g.staff, recoveryCodes: g.recovery_codes });

export const httpClient: ApiClient = {
  auth: {
    login: async (login, password) => {
      const r = await request<{ mfa_required: boolean; enrollment_required: boolean; challenge_token: string; expires_in: number }>(
        'POST', '/auth/login', { body: { login, password } });
      return { mfaRequired: r.mfa_required, enrollmentRequired: r.enrollment_required, challengeToken: r.challenge_token, expiresIn: r.expires_in };
    },
    enroll: async (challengeToken) => {
      const r = await request<{ secret: string; provisioning_uri: string }>('POST', '/auth/mfa/enroll', { bearer: challengeToken });
      return { secret: r.secret, provisioningUri: r.provisioning_uri };
    },
    confirm: async (challengeToken, code) =>
      toGrant(await request<GrantBody>('POST', '/auth/mfa/confirm', { bearer: challengeToken, body: { code } })),
    verify: async (challengeToken, proof) =>
      toGrant(await request<GrantBody>('POST', '/auth/mfa/verify', { bearer: challengeToken, body: proof })),
    me: () => request<StaffProfile>('GET', '/auth/me'),
    logout: async () => { await request('POST', '/auth/logout'); },
  },
  dashboard: {
    capabilities: () => request<Capabilities>('GET', '/dashboard/capabilities'),
    overview: async () => (await request<{ metrics: OverviewMetrics }>('GET', '/dashboard/overview')).metrics,
  },
  review: {
    summary: async () => {
      // `reported` and `offices` are absent for staff without listing_reports.manage / organizations.review.
      const { queues } = await request<{ queues: { new: number; edited: number; duplicates: number; reported?: number; offices?: number } }>('GET', '/reviews/summary');
      const counts: Partial<Record<ReviewQueue, number>> = { new: queues.new, edited: queues.edited, duplicate: queues.duplicates, reported: queues.reported, offices: queues.offices };
      return counts;
    },
    tasks: async (queue, page) => toPage(await request<PageA<ReviewTask>>('GET', `/reviews${qs({ queue, page })}`)),
    task: (id) => request<ReviewTaskDetail>('GET', `/reviews/${id}`),
    claim: (id) => request<ReviewClaim>('POST', `/reviews/${id}/claim`),
    release: async (id) => { await request('POST', `/reviews/${id}/release`); },
    decide: async (id, { decision, claimToken, reasonCode, note }) => (await request<{ task: ReviewTask }>('POST', `/reviews/${id}/decision`, {
      body: { decision, claim_token: claimToken, reason_code: reasonCode ?? null, note: note ?? null },
    })).task,
    rejectionReasons: async () => (await request<{ items: RejectionReason[] }>('GET', '/reviews/rejection-reasons')).items,
    reports: async (page) => toPage(await request<PageA<ListingReport>>('GET', `/reviews/reports${qs({ page })}`)),
    duplicates: async (page) => toPage(await request<PageA<DuplicateCandidate>>('GET', `/reviews/duplicates${qs({ page })}`)),
  },
  organizations: {
    verifications: async (page) => toPage(await request<PageA<OfficeVerificationItem>>('GET', `/organizations/verifications${qs({ page })}`)),
    verification: (id) => request<OfficeVerificationDetail>('GET', `/organizations/verifications/${id}`),
    decide: async (id, decision, reason) => {
      await request('POST', `/organizations/verifications/${id}/decision`, { body: { decision, ...(reason ? { reason } : {}) } });
    },
  },
  // Not wired to the Laravel API yet: these paths predate it (see the mock for the intended behaviour).
  requests: {
    list: (p) => request('GET', `/requests${qs(p)}`),
    get: (id) => request('GET', `/requests/${id}`),
    matches: (id) => request('GET', `/requests/${id}/matches`),
    act: (id, action, payload) => request('POST', `/requests/${id}/actions/${action}`, { body: payload ?? {} }),
    assignees: () => request('GET', '/team?role=followup'),
  },
  pii: { revealPhone: (s) => request('POST', '/pii/phone-reveals', { body: s }) },
  audit: { list: (p) => request('GET', `/audit${qs(p)}`) },
};
