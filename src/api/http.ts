import type { ApiClient } from './contract';
import { ApiError } from './errors';
import { file } from './transport';
import { adminPath } from './adminPath';
import { env } from '@/config/env';
import { useSession } from '@/features/auth/sessionStore';
import type {
  AccessGrant, AdminRequest, AuditLogEntry, Capabilities, CatalogItem, DuplicateCandidate, ListingReport, OfficeVerificationDetail,
  OfficeVerificationItem, OverviewMetrics, Paginated, RejectionReason, RequestDetail, RequestEvent, RequestMatch, RequestOffer,
  ReviewClaim, ReviewQueue, ReviewTask, ReviewTaskDetail, SensitiveAccessEntry, StaffMember, StaffProfile,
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
interface Envelope<T> { success: boolean; data: T; meta?: { pagination?: Paginated<unknown>['meta'] } }

interface RequestOptions {
  body?: unknown;
  /** Send this token instead of the stored access token (the MFA challenge token). */
  bearer?: string;
  /** Call the public API (env.publicBaseUrl) without any token. */
  anonymous?: boolean;
}

/** Sends one request under the admin API root (or the public one); resolves only for a 2xx response. */
async function send(method: string, path: string, { body, bearer, anonymous }: RequestOptions = {}): Promise<Response> {
  const token = anonymous ? undefined : bearer ?? useSession.getState().token;
  const headers: Record<string, string> = { Accept: 'application/json' };
  if (body !== undefined) headers['Content-Type'] = 'application/json';
  if (token) headers.Authorization = `Bearer ${token}`;

  let res: Response;
  try {
    res = await fetch(`${anonymous ? env.publicBaseUrl : env.apiBaseUrl}${path}`, {
      method,
      headers,
      credentials: 'omit',
      body: body === undefined ? undefined : JSON.stringify(body),
    });
  } catch {
    throw ApiError.network();
  }

  if (!res.ok) {
    const json: unknown = await res.json().catch(() => null);
    const retryAfter = Number(res.headers.get('Retry-After')) || undefined;
    const error = ApiError.fromBody(res.status, json, retryAfter);
    // MFA steps carry their own challenge token: their 401 is handled on the login form.
    if (error.isUnauthorized && bearer === undefined && !anonymous && useSession.getState().token) useSession.getState().end(error.code);
    throw error;
  }
  return res;
}

async function envelope<T>(method: string, path: string, options?: RequestOptions): Promise<Envelope<T> | null> {
  const res = await send(method, path, options);
  return res.status === 204 ? null : ((await res.json().catch(() => null)) as Envelope<T> | null);
}

async function request<T>(method: string, path: string, options?: RequestOptions): Promise<T> {
  return (await envelope<T>(method, path, options))?.data as T;
}

/** GET a URL the API handed out (e.g. `logo_url`) as a Blob, through the configured API root only. */
async function blobAt(url: string): Promise<Blob> {
  const path = adminPath(url);
  if (path === null) throw ApiError.fromBody(400, null);
  return (await send('GET', path)).blob();
}

/** Pagination shape A: { items, pagination } → Paginated. */
interface PageA<T> { items: T[]; pagination: Paginated<T>['meta'] }
const toPage = <T,>(page: PageA<T>): Paginated<T> => ({ data: page.items, meta: page.pagination });

/** Pagination shape B (audit logs): `data` is the array, the pagination sits in `meta`. */
async function pageB<T>(path: string): Promise<Paginated<T>> {
  const body = await envelope<T[]>('GET', path);
  const data = body?.data ?? [];
  return { data, meta: body?.meta?.pagination ?? { current_page: 1, last_page: 1, per_page: data.length, total: data.length } };
}

const qs = (o: object) => {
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
    image: blobAt,
  },
  requests: {
    list: async ({ status, assignedStaffId, unassigned, reference, noResponse, page }) => toPage(await request<PageA<AdminRequest>>('GET', `/requests${qs({
      status, assigned_staff_id: assignedStaffId, unassigned: unassigned ? 1 : undefined, reference,
      no_response: noResponse === undefined ? undefined : noResponse ? 1 : 0, page,
    })}`)),
    get: (id) => request<RequestDetail>('GET', `/requests/${id}`),
    matches: async (id, page) => toPage(await request<PageA<RequestMatch>>('GET', `/requests/${id}/matches${qs({ page })}`)),
    accept: async (id) => (await request<{ request: AdminRequest }>('POST', `/requests/${id}/accept`)).request,
    reject: async (id, { reasonCode, note }) => (await request<{ request: AdminRequest }>('POST', `/requests/${id}/reject`, {
      body: { reason_code: reasonCode, ...(note ? { note } : {}) },
    })).request,
    merge: async (id, targetId) => {
      const r = await request<{ request: AdminRequest; merged_request: AdminRequest }>('POST', `/requests/${id}/merge`, { body: { target_request_id: targetId } });
      return { request: r.request, mergedRequest: r.merged_request };
    },
    assign: async (id, staffId) => (await request<{ request: AdminRequest }>('POST', `/requests/${id}/assign`, { body: { staff_id: staffId } })).request,
    sendOffers: (id, { listingIds, note }) => request<{ offers: RequestOffer[]; request: AdminRequest }>('POST', `/requests/${id}/offers`, {
      body: { listing_ids: listingIds, ...(note ? { note } : {}) },
    }),
    close: async (id, { reason, note }) => (await request<{ request: AdminRequest }>('POST', `/requests/${id}/close`, {
      body: { reason, ...(note ? { note } : {}) },
    })).request,
    addNote: async (id, body) => (await request<{ event: RequestEvent }>('POST', `/requests/${id}/notes`, { body: { body } })).event,
    revealSeekerPhone: (id, purpose) => request<{ phone: string }>('POST', `/requests/${id}/seeker-phone/reveal`, { body: { purpose } }),
  },
  staff: {
    list: async ({ status, search, page, perPage } = {}) => toPage(await request<PageA<StaffMember>>('GET', `/staff${qs({ status, search, page, per_page: perPage })}`)),
  },
  catalog: {
    list: async (resource, { regionId } = {}) =>
      (await request<{ items: CatalogItem[] }>('GET', `/catalog/${resource}${qs({ region_id: regionId })}`, { anonymous: true })).items,
  },
  audit: {
    actions: (p) => pageB<AuditLogEntry>(`/audit-logs${qs(p)}`),
    access: (p) => pageB<SensitiveAccessEntry>(`/sensitive-access-logs${qs(p)}`),
    exportActions: (p) => file('/audit-logs/export', { ...p }, 'audit-logs.csv'),
    exportAccess: (p) => file('/sensitive-access-logs/export', { ...p }, 'sensitive-access-logs.csv'),
  },
};
