import { afterEach, describe, expect, it, vi } from 'vitest';
import { httpClient } from './http';
import { useSession } from '@/features/auth/sessionStore';

// The real i18n module sets <html dir>, and these tests run without a DOM.
vi.mock('@/i18n', () => ({ default: { exists: () => false, t: (key: string) => key, language: 'ar' } }));

/**
 * The HTTP client must call the routes the Laravel API actually has (php artisan route:list
 * --path=api/v1/admin) and unwrap each pagination shape (DASHBOARD_API.md §4).
 */
const calls: { url: string; init: RequestInit }[] = [];

function respond(body: unknown, status = 200) {
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
  }));
}

const last = () => calls.at(-1)!;
const bodyOf = () => JSON.parse(String(last().init.body)) as unknown;
const headersOf = () => last().init.headers as Record<string, string>;
const pagination = { current_page: 2, per_page: 25, total: 30, last_page: 2 };

afterEach(() => {
  calls.length = 0;
  vi.unstubAllGlobals();
  useSession.setState({ token: null });
});

describe('requests (§22)', () => {
  it('lists with the API filter names and unwraps shape A', async () => {
    respond({ success: true, data: { items: [{ id: 'r1' }], pagination } });
    const page = await httpClient.requests.list({ status: 'pending_review', unassigned: true, assignedStaffId: undefined, page: 2 });
    expect(last().url).toBe('/api/v1/admin/requests?status=pending_review&unassigned=1&page=2');
    expect(page).toEqual({ data: [{ id: 'r1' }], meta: pagination });
  });

  it('posts each action to its own route', async () => {
    respond({ success: true, data: { request: { id: 'r1' } } });
    await httpClient.requests.accept('r1');
    expect([last().init.method, last().url]).toEqual(['POST', '/api/v1/admin/requests/r1/accept']);

    await httpClient.requests.reject('r1', { reasonCode: 'other', note: 'x' });
    expect(last().url).toBe('/api/v1/admin/requests/r1/reject');
    expect(bodyOf()).toEqual({ reason_code: 'other', note: 'x' });

    await httpClient.requests.assign('r1', 's1');
    expect(bodyOf()).toEqual({ staff_id: 's1' });

    await httpClient.requests.close('r1', { reason: 'found_elsewhere' });
    expect(last().url).toBe('/api/v1/admin/requests/r1/close');
    expect(bodyOf()).toEqual({ reason: 'found_elsewhere' });
  });

  it('merges with target_request_id and returns both requests', async () => {
    respond({ success: true, data: { request: { id: 'target' }, merged_request: { id: 'source' } } });
    const r = await httpClient.requests.merge('source', 'target');
    expect(last().url).toBe('/api/v1/admin/requests/source/merge');
    expect(bodyOf()).toEqual({ target_request_id: 'target' });
    expect(r).toEqual({ request: { id: 'target' }, mergedRequest: { id: 'source' } });
  });

  it('sends offers, notes and phone reveals with the API field names', async () => {
    respond({ success: true, data: { offers: [], request: { id: 'r1' }, event: { id: 'e1' } } });
    await httpClient.requests.sendOffers('r1', { listingIds: ['l1', 'l2'], note: 'n' });
    expect(last().url).toBe('/api/v1/admin/requests/r1/offers');
    expect(bodyOf()).toEqual({ listing_ids: ['l1', 'l2'], note: 'n' });

    expect(await httpClient.requests.addNote('r1', 'hello')).toEqual({ id: 'e1' });
    expect(bodyOf()).toEqual({ body: 'hello' });

    respond({ success: true, data: { phone: '+963933123445' } });
    expect(await httpClient.requests.revealSeekerPhone('r1', 'call back')).toEqual({ phone: '+963933123445' });
    expect(last().url).toBe('/api/v1/admin/requests/r1/seeker-phone/reveal');
    expect(bodyOf()).toEqual({ purpose: 'call back' });
  });
});

describe('audit (§19)', () => {
  it('reads both logs and unwraps shape B (data[] + meta.pagination)', async () => {
    respond({ success: true, data: [{ id: 'a1' }], meta: { request_id: 'x', pagination } });
    const actions = await httpClient.audit.actions({ page: 2 });
    expect(last().url).toBe('/api/v1/admin/audit-logs?page=2');
    expect(actions).toEqual({ data: [{ id: 'a1' }], meta: pagination });

    await httpClient.audit.access({ page: 1, field: 'phone' });
    expect(last().url).toBe('/api/v1/admin/sensitive-access-logs?page=1&field=phone');
  });
});

describe('public catalog', () => {
  it('calls the public API without the staff token', async () => {
    useSession.setState({ token: 'staff-token' });
    respond({ success: true, data: { items: [{ id: 'n1' }] } });
    expect(await httpClient.catalog.list('neighborhoods', { regionId: 'reg' })).toEqual([{ id: 'n1' }]);
    expect(last().url).toBe('/api/v1/public/catalog/neighborhoods?region_id=reg');
    expect(headersOf().Authorization).toBeUndefined();
  });

  it('sends the staff token to admin routes', async () => {
    useSession.setState({ token: 'staff-token' });
    respond({ success: true, data: { items: [], pagination } });
    await httpClient.staff.list({ perPage: 100 });
    expect(last().url).toBe('/api/v1/admin/staff?per_page=100');
    expect(headersOf().Authorization).toBe('Bearer staff-token');
  });
});
