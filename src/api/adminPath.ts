const ADMIN_ROOT = '/api/v1/admin/';

/**
 * The path under the admin API root of a URL the API handed out (e.g. an office `logo_url`),
 * or null if it does not point into the admin API.
 *
 * Laravel builds such URLs from its own host. Re-rooting them on env.apiBaseUrl keeps the dev
 * proxy working and means the staff bearer token is only ever sent to the configured API,
 * never to whatever host a URL in a response names.
 */
export function adminPath(url: string): string | null {
  let parsed: URL;
  try { parsed = new URL(url, 'http://localhost'); } catch { return null; }
  const at = parsed.pathname.indexOf(ADMIN_ROOT);
  return at === -1 ? null : parsed.pathname.slice(at + ADMIN_ROOT.length - 1) + parsed.search;
}
