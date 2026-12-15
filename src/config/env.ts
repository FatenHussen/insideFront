const mode = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock';

export const env = {
  apiMode: mode as 'http' | 'mock',
  /** The admin API root, e.g. "/api/v1/admin" (dev proxy) or "https://api.insidesy.com/api/v1/admin". */
  apiBaseUrl: (import.meta.env.VITE_API_BASE_URL || '/api/v1/admin').replace(/\/+$/, ''),
} as const;
