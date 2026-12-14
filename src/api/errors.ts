import type { ValidationErrorBody } from '@/domain/types';

export class ApiError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly fieldErrors: Record<string, string[]> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static fromBody(status: number, body: unknown): ApiError {
    const b = body as Partial<ValidationErrorBody> | null;
    return new ApiError(status, b?.message ?? `HTTP ${status}`, b?.errors ?? {});
  }

  get isUnauthorized() { return this.status === 401; }
  get isForbidden() { return this.status === 403; }
  /** 409: e.g. review item locked by another reviewer, or illegal state transition. */
  get isConflict() { return this.status === 409; }
}
