const mode = import.meta.env.VITE_API_MODE === 'http' ? 'http' : 'mock';

export const env = {
  apiMode: mode as 'http' | 'mock',
  apiBaseUrl: import.meta.env.VITE_API_BASE_URL ?? '/api/admin/v1',
} as const;
