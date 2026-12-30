import i18n from '@/i18n';

/**
 * Error body of every failed API call (docs/DASHBOARD_API.md §3.2):
 * { success: false, error: { code, message, details, request_id } }.
 */
interface ErrorBody {
  error?: { code?: unknown; message?: unknown; details?: unknown; request_id?: unknown };
}

const isRecord = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

/**
 * Keeps only `field → string[]` entries: details may also carry non-field data (e.g. a limit).
 * LISTING_INCOMPLETE nests its fields one level deeper, under `details.errors` (§21.10.4).
 */
function fieldErrorsOf(body: unknown): Record<string, string[]> {
  const details = isRecord(body) && isRecord(body.errors) ? body.errors : body;
  if (!isRecord(details)) return {};
  const fields: Record<string, string[]> = {};
  for (const [field, value] of Object.entries(details)) {
    if (Array.isArray(value) && value.every((m) => typeof m === 'string')) fields[field] = value;
  }
  return fields;
}

/** User-facing text for an error code, in the current language; falls back to the server's message. */
function messageFor(code: string, status: number, serverMessage: string, retryAfter?: number): string {
  const key = `errors.${code}`;
  if (i18n.exists(key)) return i18n.t(key, { seconds: retryAfter ?? '' });
  if (status === 409) return i18n.t('errors.CONFLICT');
  return serverMessage || i18n.t('errors.UNKNOWN');
}

export class ApiError extends Error {
  constructor(
    /** HTTP status; 0 when the request never reached the server. */
    public readonly status: number,
    /** Stable `error.code`, e.g. VALIDATION_ERROR, TOKEN_EXPIRED, REVIEW_TASK_LOCKED. */
    public readonly code: string,
    message: string,
    /** `error.details` of a 422: field → messages. */
    public readonly fieldErrors: Record<string, string[]> = {},
    public readonly serverMessage = message,
    public readonly requestId?: string,
    /** Seconds from the Retry-After header of a 429. */
    public readonly retryAfter?: number,
    /** Raw `error.details`, for business-rule data such as `limit` or `reason`. */
    public readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static fromBody(status: number, body: unknown, retryAfter?: number): ApiError {
    const error = (body as ErrorBody | null)?.error;
    const code = typeof error?.code === 'string' ? error.code : status >= 500 ? 'INTERNAL_ERROR' : 'HTTP_ERROR';
    const serverMessage = typeof error?.message === 'string' ? error.message : '';
    const requestId = typeof error?.request_id === 'string' ? error.request_id : undefined;
    return new ApiError(status, code, messageFor(code, status, serverMessage, retryAfter), fieldErrorsOf(error?.details), serverMessage, requestId, retryAfter, isRecord(error?.details) ? error.details : {});
  }

  /** fetch() itself failed ("Failed to fetch"): offline, DNS, CORS or the server is down. */
  static network(): ApiError {
    return new ApiError(0, 'NETWORK_ERROR', i18n.t('errors.NETWORK_ERROR'));
  }

  /** First message for a field of a 422, if any. */
  field(name: string): string | undefined {
    return this.fieldErrors[name]?.[0];
  }

  get isUnauthorized() { return this.status === 401; }
  get isExpired() { return this.code === 'TOKEN_EXPIRED'; }
  get isForbidden() { return this.status === 403; }
  /** 409: e.g. a review item claimed by another reviewer, or an illegal state transition. */
  get isConflict() { return this.status === 409; }
  get isNetwork() { return this.status === 0; }
}

/** Display text for anything thrown by a query or mutation. */
export function errorMessage(error: unknown): string {
  if (error instanceof ApiError) return error.message;
  return i18n.t('errors.UNKNOWN');
}
