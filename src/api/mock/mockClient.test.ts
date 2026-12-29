import { beforeEach, describe, expect, it, vi } from 'vitest';
import { mockClient as api } from './mockClient';
import { ApiError } from '../errors';
import { useSession } from '@/features/auth/sessionStore';

// The real i18n module sets <html dir>, and these tests run without a DOM.
vi.mock('@/i18n', () => ({ default: { exists: () => false, t: (key: string) => key, language: 'ar' } }));

/** The mock waits a few hundred ms per call; run its timers instead of waiting. */
async function run<T>(p: Promise<T>): Promise<T> {
  await vi.runAllTimersAsync();
  return p;
}

async function signIn(login: string) {
  const challenge = await run(api.auth.login(login, 'password'));
  const grant = await run(api.auth.verify(challenge.challengeToken, { code: '123456' }));
  useSession.setState({ token: grant.token });
  return grant.staff;
}

async function failure(p: Promise<unknown>): Promise<ApiError> {
  const settled = run(p.then(() => null, (e: unknown) => e));
  const e = await settled;
  if (!(e instanceof ApiError)) throw new Error('expected an ApiError');
  return e;
}

beforeEach(() => { vi.useFakeTimers(); });

describe('mock requests inbox follows the API record scope (§22.0)', () => {
  it('requests.view alone only lists requests assigned to the caller', async () => {
    const me = await signIn('followup');
    const page = await run(api.requests.list({}));
    expect(page.data.length).toBeGreaterThan(0);
    expect(page.data.every((r) => r.assigned_staff?.id === me.id)).toBe(true);
  });

  it('a request outside the scope is a 404', async () => {
    await signIn('admin');
    const other = (await run(api.requests.list({}))).data.find((r) => r.assigned_staff?.id !== '0e1f6c2a-0003-4000-8000-000000000003')!;
    await signIn('followup');
    expect((await failure(api.requests.get(other.id))).status).toBe(404);
  });
});

describe('mock request actions', () => {
  it('accepts a pending request once; a second accept is INVALID_REQUEST_TRANSITION', async () => {
    await signIn('admin');
    const pending = (await run(api.requests.list({ status: 'pending_review', unassigned: true }))).data[0]!;
    const accepted = await run(api.requests.accept(pending.id));
    expect(accepted.status).toBe('searching');
    expect(accepted.accepted_at).not.toBeNull();
    expect((await failure(api.requests.accept(pending.id))).code).toBe('INVALID_REQUEST_TRANSITION');
  });

  it('rejecting with "other" needs a note', async () => {
    await signIn('admin');
    const pending = (await run(api.requests.list({ status: 'pending_review' }))).data[0]!;
    const e = await failure(api.requests.reject(pending.id, { reasonCode: 'other' }));
    expect(e.status).toBe(422);
    expect(e.field('note')).toBeDefined();
  });

  it('merges a pending duplicate into an open request of the same seeker only', async () => {
    await signIn('admin');
    const all = (await run(api.requests.list({}))).data;
    const source = all.find((r) => r.status === 'pending_review' && all.some((o) => o.id !== r.id && o.seeker.id === r.seeker.id))!;
    const target = all.find((o) => o.id !== source.id && o.seeker.id === source.seeker.id)!;
    const stranger = all.find((o) => o.seeker.id !== source.seeker.id && o.status !== 'closed' && o.status !== 'rejected')!;

    expect((await failure(api.requests.merge(source.id, source.id))).code).toBe('MERGE_SAME_REQUEST');
    expect((await failure(api.requests.merge(source.id, stranger.id))).code).toBe('MERGE_DIFFERENT_SEEKER');

    const { request, mergedRequest } = await run(api.requests.merge(source.id, target.id));
    expect(request.id).toBe(target.id);
    expect(mergedRequest.status).toBe('closed');
    expect(mergedRequest.closure).toMatchObject({ reason: 'merged', merged_into_id: target.id, closed_by: 'staff' });
    const detail = await run(api.requests.get(target.id));
    expect(detail.merged_requests.map((m) => m.id)).toContain(source.id);
  });

  it('sends offers from matches, then closes with a staff reason', async () => {
    await signIn('admin');
    const searching = (await run(api.requests.list({ status: 'searching' }))).data[0]!;
    const matches = await run(api.requests.matches(searching.id));
    const fresh = matches.data.filter((m) => !m.already_offered).slice(0, 2).map((m) => m.listing!.id);
    const sent = await run(api.requests.sendOffers(searching.id, { listingIds: fresh, note: 'تناسب ميزانيتك' }));
    expect(sent.request.status).toBe('offers_received');
    expect(sent.offers).toHaveLength(2);
    expect((await run(api.requests.matches(searching.id))).data.filter((m) => m.already_offered).map((m) => m.listing!.id)).toEqual(expect.arrayContaining(fresh));

    const closed = await run(api.requests.close(searching.id, { reason: 'found_via_inside' }));
    expect(closed.closure).toMatchObject({ reason: 'found_via_inside', closed_by: 'staff' });
    expect((await failure(api.requests.sendOffers(searching.id, { listingIds: fresh }))).code).toBe('OFFERS_NOT_ALLOWED');
  });

  it('only assigns to active members who can view requests', async () => {
    await signIn('admin');
    const open = (await run(api.requests.list({ status: 'searching' }))).data[0]!;
    // "sales" holds no requests.* permission.
    expect((await failure(api.requests.assign(open.id, '0e1f6c2a-0006-4000-8000-000000000006'))).code).toBe('ASSIGNEE_NOT_ELIGIBLE');
    const assigned = await run(api.requests.assign(open.id, '0e1f6c2a-0004-4000-8000-000000000004'));
    expect(assigned.assigned_staff?.id).toBe('0e1f6c2a-0004-4000-8000-000000000004');
  });

  it('revealing a phone needs a purpose and writes the access log', async () => {
    await signIn('admin');
    const r = (await run(api.requests.list({}))).data[0]!;
    expect((await failure(api.requests.revealSeekerPhone(r.id, 'x'))).field('purpose')).toBeDefined();
    const { phone } = await run(api.requests.revealSeekerPhone(r.id, 'ترتيب معاينة'));
    expect(phone).toMatch(/^\+9639\d{8}$/);
    const log = await run(api.audit.access({ page: 1 }));
    expect(log.data[0]).toMatchObject({ target_type: 'customer', target_id: r.seeker.id, field: 'phone' });
    expect(log.data[0]!.purpose).toContain(r.reference);
  });
});
