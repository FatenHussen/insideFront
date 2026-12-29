const mode = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock';

/** The admin API root, e.g. "/api/v1/admin" (dev proxy) or "https://api.insidesy.com/api/v1/admin". */
const apiBaseUrl = (import.meta.env.VITE_API_BASE_URL || '/api/v1/admin').replace(/\/+$/, '');

export const env = {
  apiMode: mode as 'http' | 'mock',
  apiBaseUrl,
  /** The public API next to it ("/api/v1/public"): the catalog, read without a token. */
  publicBaseUrl: `${apiBaseUrl.replace(/\/admin$/, '')}/public`,
} as const;
