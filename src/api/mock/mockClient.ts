/**
 * In-browser backend for demos and UI work (VITE_API_MODE=mock).
 *
 * It mirrors the Laravel admin API (docs/DASHBOARD_API.md): the login → challenge token
 * → MFA → access token flow, permission checks (403), review claims (409), validation
 * (422) and the same error codes — so the UI is built against realistic behaviour.
 */
import type { ApiClient } from '../contract';
import { ApiError } from '../errors';
import type {
  AccessGrant, AdminRequest, AuditLogEntry, Capabilities, OverviewMetrics, Paginated, RequestEvent, RequestMatch, ReviewQueue,
  StaffMember, StaffProfile,
} from '@/domain/types';
import { can } from '@/domain/rbac';
import { isOpenRequest } from '@/domain/stateMachines';
import { useSession } from '@/features/auth/sessionStore';
import { sectionsFor } from './sections';
import {
  CATALOG, PHONES, REJECTION_REASONS, TEAM, officeImageSvg, seedAccessLogs, seedAuditLogs, seedDuplicates, seedListings, seedReports,
  seedRequests, seedTasks, seedVerifications, type DemoRequest,
} from './seed';

const CHALLENGE_TTL = 300;
const CLAIM_MINUTES = 15;

const listings = seedListings();

const db = {
  tasks: seedTasks(),
  reports: seedReports(),
  duplicates: seedDuplicates(),
  verifications: seedVerifications(),
  listings,
  requests: seedRequests(listings),
  auditLogs: seedAuditLogs(),
  accessLogs: seedAccessLogs(),
  /** challenge token → staff id + expiry. */
  challenges: new Map<string, { staffId: string; expiresAt: number }>(),
  /** task id → claim. */
  claims: new Map<string, { staffId: string; token: string; expiresAt: number }>(),
  enrolling: new Set<string>(),
};

const delay = (ms = 250 + Math.random() * 250) => new Promise((r) => setTimeout(r, ms));

/** Throws exactly what the HTTP client would for the same API error body. */
function fail(status: number, code: string, details: Record<string, string[]> = {}, message = ''): never {
  throw ApiError.fromBody(status, { error: { code, message, details } });
}

/** `from`/`to` are YYYY-MM-DD and `to` covers its whole day (§19.1). */
const inDays = (at: string, from?: string, to?: string) => (!from || at.slice(0, 10) >= from) && (!to || at.slice(0, 10) <= to);

const randomToken = () => Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => b.toString(16).padStart(2, '0')).join('');

function staffById(id: string | undefined): StaffProfile | undefined {
  return TEAM.find((m) => m.profile.id === id)?.profile;
}

/** The staff member behind the stored access token ("mock.<staffId>.<random>"). */
function currentStaff(): StaffProfile {
  const token = useSession.getState().token;
  const staff = staffById(token?.startsWith('mock.') ? token.split('.')[1] : undefined);
  if (!staff) {
    if (token) useSession.getState().end('UNAUTHENTICATED');
    fail(401, 'UNAUTHENTICATED');
  }
  return staff;
}

function authorize(permission: string): StaffProfile {
  const staff = currentStaff();
  if (!can(staff.permissions, permission)) fail(403, 'FORBIDDEN');
  return staff;
}

function challengeStaff(challengeToken: string): StaffProfile {
  const challenge = db.challenges.get(challengeToken);
  if (!challenge) fail(401, 'UNAUTHENTICATED');
  if (challenge.expiresAt <= Date.now()) {
    db.challenges.delete(challengeToken);
    fail(401, 'TOKEN_EXPIRED');
  }
  return staffById(challenge.staffId)!;
}

function grant(challengeToken: string, staff: StaffProfile, recoveryCodes?: string[]): AccessGrant {
  db.challenges.delete(challengeToken);
  return { token: `mock.${staff.id}.${randomToken()}`, expiresAt: new Date(Date.now() + 12 * 3_600_000).toISOString(), staff: structuredClone(staff), recoveryCodes };
}

const randomUuid = () => crypto.randomUUID();

/** Appends to the action log, as the API's AuditLogger does. */
function log(entry: Pick<AuditLogEntry, 'event_type'> & Partial<Omit<AuditLogEntry, 'id' | 'occurred_at'>>) {
  db.auditLogs.unshift({
    id: randomUuid(), actor_type: 'staff_user', actor_id: currentStaff().id, target_type: null, target_id: null, request_id: randomUuid(),
    occurred_at: new Date().toISOString(), metadata: {}, before_values: {}, after_values: {}, ...entry,
  });
}

function paginate<T>(rows: T[], page = 1, perPage = 25): Paginated<T> {
  const start = (page - 1) * perPage;
  return {
    data: structuredClone(rows.slice(start, start + perPage)),
    meta: { current_page: page, per_page: perPage, total: rows.length, last_page: Math.max(1, Math.ceil(rows.length / perPage)) },
  };
}

function findTask(id: string) {
  const detail = db.tasks.find((t) => t.task.id === id);
  if (!detail) fail(404, 'NOT_FOUND');
  return detail;
}

/** The task as the API shows it to `staffId`: claim fields and read_only are per viewer. */
function viewTask(id: string, staffId: string) {
  const detail = findTask(id);
  const claim = db.claims.get(id);
  const live = claim && claim.expiresAt > Date.now() ? claim : undefined;
  return structuredClone({
    ...detail,
    task: {
      ...detail.task,
      claimed_by: live?.staffId ?? null,
      claim_expires_at: live ? new Date(live.expiresAt).toISOString() : null,
      read_only: (!!live && live.staffId !== staffId) || detail.task.status !== 'open',
    },
  });
}

/* ---- Property requests: the record scope of §22.0 ---- */

const seesAllRequests = (staff: StaffProfile) => can(staff.permissions, 'requests.view_all');

/** requests.view_all sees every request; anyone else only those assigned to them. Out of scope is a 404. */
function scopedRequest(staff: StaffProfile, id: string): DemoRequest {
  const r = db.requests.find((x) => x.request.id === id);
  if (!r || (!seesAllRequests(staff) && r.request.assigned_staff?.id !== staff.id)) fail(404, 'NOT_FOUND');
  return r;
}

/** Route permission + record scope, as every {propertyRequest} route applies them. */
function requestFor(id: string, permission?: string): { staff: StaffProfile; r: DemoRequest } {
  const staff = currentStaff();
  if (permission ? !can(staff.permissions, permission) : !can(staff.permissions, 'requests.view') && !seesAllRequests(staff)) fail(403, 'FORBIDDEN');
  return { staff, r: scopedRequest(staff, id) };
}

function event(r: DemoRequest, staff: StaffProfile | null, e: Pick<RequestEvent, 'event_type'> & Partial<RequestEvent>): RequestEvent {
  const now = new Date().toISOString();
  const recorded: RequestEvent = {
    id: randomUuid(), actor_type: staff ? 'staff' : 'system', actor_id: staff?.id ?? null, from_status: null, to_status: null,
    payload: {}, occurred_at: now, visible_to_seeker: true, ...e,
  };
  r.timeline.push(recorded);
  if (recorded.visible_to_seeker) r.request.last_activity_at = now;
  r.request.updated_at = now;
  return recorded;
}

/** A status change: the request timeline event plus the audit-log entry. */
function moveRequest(r: DemoRequest, staff: StaffProfile, to: AdminRequest['status'], e: Pick<RequestEvent, 'event_type'> & Partial<RequestEvent>, auditEvent: string) {
  const from = r.request.status;
  r.request.status = to;
  event(r, staff, { from_status: from, to_status: to, ...e });
  log({ event_type: auditEvent, target_type: 'property_request', target_id: r.request.id, before_values: { status: from }, after_values: { status: to } });
}

const presentRequest = (r: DemoRequest): AdminRequest => structuredClone({ ...r.request, offers_count: undefined });
const requireNote = (field: string, value: string | undefined, max: number) => {
  if (value && value.length > max) fail(422, 'VALIDATION_ERROR', { [field]: [`The ${field} field must not be greater than ${max} characters.`] });
};

// Seed one live claim held by another reviewer, so the "locked" state is visible.
db.tasks.filter((t) => t.task.claimed_by).forEach((t) => db.claims.set(t.task.id, { staffId: t.task.claimed_by!, token: randomToken(), expiresAt: Date.now() + 10 * 60_000 }));

function staffMember({ profile }: (typeof TEAM)[number], i: number): StaffMember {
  return {
    id: profile.id, username: profile.username, full_name: profile.full_name, email: profile.email, status: profile.status,
    mfa_enabled: profile.mfa_enrolled, last_login_at: new Date(Date.now() - (i + 1) * 5_400_000).toISOString(),
    created_at: '2026-11-20T10:00:00.000000Z', roles: profile.roles.map((name, k) => ({ id: `role-${name}-${k}`, name })), permissions: [...profile.permissions],
  };
}

export const mockClient: ApiClient = {
  auth: {
    async login(login, password) {
      await delay();
      const id = login.trim().toLowerCase();
      const member = TEAM.find((m) => (m.profile.username === id || m.profile.email === id) && m.password === password);
      if (!member || member.profile.status !== 'active') fail(422, 'VALIDATION_ERROR', { credentials: ['The supplied credentials are invalid.'] });
      for (const [token, c] of db.challenges) if (c.staffId === member.profile.id) db.challenges.delete(token);
      const challengeToken = `mock-challenge.${randomToken()}`;
      db.challenges.set(challengeToken, { staffId: member.profile.id, expiresAt: Date.now() + CHALLENGE_TTL * 1000 });
      return { mfaRequired: true, enrollmentRequired: !member.profile.mfa_enrolled, challengeToken, expiresIn: CHALLENGE_TTL };
    },
    async enroll(challengeToken) {
      await delay();
      const staff = challengeStaff(challengeToken);
      if (staff.mfa_enrolled) fail(403, 'FORBIDDEN');
      db.enrolling.add(staff.id);
      const secret = 'JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP';
      return { secret, provisioningUri: `otpauth://totp/INSIDE:${staff.username}?secret=${secret}&issuer=INSIDE` };
    },
    async confirm(challengeToken, code) {
      await delay();
      const staff = challengeStaff(challengeToken);
      if (staff.mfa_enrolled || !db.enrolling.has(staff.id)) fail(403, 'FORBIDDEN');
      if (!/^\d{6}$/.test(code)) fail(422, 'VALIDATION_ERROR', { code: ['The code field must be 6 digits.'] });
      staff.mfa_enrolled = true;
      db.enrolling.delete(staff.id);
      return grant(challengeToken, staff, Array.from({ length: 10 }, () => randomToken().slice(0, 32)));
    },
    async verify(challengeToken, proof) {
      await delay();
      const staff = challengeStaff(challengeToken);
      if (!staff.mfa_enrolled) fail(403, 'FORBIDDEN');
      if ('code' in proof && !/^\d{6}$/.test(proof.code)) fail(422, 'VALIDATION_ERROR', { code: ['The verification code is invalid or has already been used.'] });
      if ('recovery_code' in proof && !/^[a-fA-F0-9]{32}$/.test(proof.recovery_code)) fail(422, 'VALIDATION_ERROR', { recovery_code: ['The recovery code format is invalid.'] });
      return grant(challengeToken, staff);
    },
    async me() { await delay(80); return structuredClone(currentStaff()); },
    async logout() { await delay(80); currentStaff(); },
  },

  dashboard: {
    async capabilities() {
      await delay(80);
      const staff = currentStaff();
      const capabilities: Capabilities = {
        sections: sectionsFor(staff.permissions),
        permissions: [...staff.permissions],
        roles: [...staff.roles],
      };
      return capabilities;
    },
    async overview() {
      await delay();
      const staff = currentStaff();
      const has = (p: string) => can(staff.permissions, p);
      const metrics: OverviewMetrics = {};
      if (has('staff.view')) Object.assign(metrics, { staff_active: TEAM.length, staff_suspended: 0 });
      if (has('roles.view')) metrics.roles_total = 5;
      if (has('customers.view')) Object.assign(metrics, { customers_active: 4210, customers_suspended: 9 });
      if (has('organizations.view')) Object.assign(metrics, { organizations_verified: 85, organizations_suspended: 2 });
      if (has('organizations.review')) metrics.organization_verifications_pending = db.verifications.filter((v) => v.verification.status === 'pending').length;
      if (has('subscriptions.view')) metrics.subscriptions_active = 70;
      if (has('promotions.view')) metrics.promotions_active = 4;
      return metrics;
    },
  },

  review: {
    async summary() {
      const staff = authorize('listings.review');
      await delay(120);
      const open = db.tasks.filter((t) => t.task.status === 'open');
      const counts: Partial<Record<ReviewQueue, number>> = {
        new: open.filter((t) => t.task.queue === 'new').length,
        edited: open.filter((t) => t.task.queue === 'edited').length,
        duplicate: db.duplicates.filter((d) => d.status === 'open').length,
      };
      // Like the API, these keys are absent for staff who may not open those queues.
      if (can(staff.permissions, 'listing_reports.manage')) counts.reported = new Set(db.reports.filter((r) => r.status === 'open').map((r) => r.listing_id)).size;
      if (can(staff.permissions, 'organizations.review')) counts.offices = db.verifications.filter((v) => v.verification.status === 'pending').length;
      return counts;
    },
    async tasks(queue, page) {
      const staff = authorize('listings.review');
      await delay();
      const rows = db.tasks.filter((t) => t.task.queue === queue && t.task.status === 'open')
        .sort((a, b) => a.task.submitted_at.localeCompare(b.task.submitted_at))
        .map((t) => viewTask(t.task.id, staff.id).task);
      return paginate(rows, page);
    },
    async task(id) {
      const staff = authorize('listings.review');
      await delay(150);
      return viewTask(id, staff.id);
    },
    async claim(id) {
      const staff = authorize('listings.review');
      await delay(150);
      const detail = findTask(id);
      if (detail.task.status !== 'open') fail(409, 'REVIEW_TASK_CLOSED');
      const held = db.claims.get(id);
      if (held && held.expiresAt > Date.now() && held.staffId !== staff.id) fail(409, 'REVIEW_TASK_LOCKED');
      const token = randomToken() + randomToken().slice(0, 24);
      db.claims.set(id, { staffId: staff.id, token, expiresAt: Date.now() + CLAIM_MINUTES * 60_000 });
      const view = viewTask(id, staff.id);
      return { task: view.task, claim_token: token, claim_expires_at: view.task.claim_expires_at };
    },
    async release(id) {
      const staff = currentStaff();
      if (db.claims.get(id)?.staffId === staff.id) db.claims.delete(id);
    },
    async decide(id, { decision, claimToken, reasonCode, note }) {
      const staff = authorize('listings.review');
      if (!can(staff.permissions, decision === 'approve' ? 'listings.approve' : 'listings.reject')) fail(403, 'FORBIDDEN');
      await delay();
      const detail = findTask(id);
      if (decision !== 'approve' && !reasonCode) fail(422, 'VALIDATION_ERROR', { reason_code: ['The reason code field is required unless decision is in approve.'] });
      if (reasonCode && !REJECTION_REASONS.some((r) => r.code === reasonCode && r.is_active)) fail(422, 'UNKNOWN_REJECTION_REASON');
      if (detail.task.status !== 'open') fail(409, 'REVIEW_TASK_CLOSED');
      const claim = db.claims.get(id);
      if (!claim || claim.staffId !== staff.id || claim.token !== claimToken || claim.expiresAt <= Date.now()) fail(409, 'REVIEW_CLAIM_REQUIRED');
      db.claims.delete(id);
      Object.assign(detail.task, { status: 'decided', decision, reason_code: reasonCode ?? null, reason_note: note ?? null, decided_at: new Date().toISOString() });
      log({ event_type: 'listing.review_decided', target_type: 'listing', target_id: detail.listing.id, metadata: { decision, reason_code: reasonCode ?? null } });
      return viewTask(id, staff.id).task;
    },
    async rejectionReasons() {
      authorize('listings.review');
      await delay(100);
      return structuredClone(REJECTION_REASONS);
    },
    async reports(page) {
      authorize('listing_reports.manage');
      await delay();
      return paginate(db.reports.filter((r) => r.status === 'open'), page);
    },
    async duplicates(page) {
      authorize('listings.review');
      await delay();
      return paginate(db.duplicates.filter((d) => d.status === 'open'), page);
    },
  },

  organizations: {
    async verifications(page) {
      authorize('organizations.review');
      await delay();
      const rows = db.verifications.filter((v) => v.verification.status === 'pending')
        .sort((a, b) => a.verification.submitted_at.localeCompare(b.verification.submitted_at))
        .map(({ verification: { decision: _d, ...v }, organization }) => ({ ...v, organization: { id: organization.id, commercial_name: organization.commercial_name } }));
      return paginate(rows, page, 20);
    },
    async verification(id) {
      authorize('organizations.review');
      await delay(150);
      const v = db.verifications.find((x) => x.verification.id === id);
      if (!v) fail(404, 'NOT_FOUND');
      return structuredClone(v);
    },
    async decide(id, decision, reason) {
      const staff = authorize('organizations.review');
      if (!can(staff.permissions, decision === 'approved' ? 'organizations.approve' : 'organizations.reject')) fail(403, 'FORBIDDEN');
      await delay();
      const v = db.verifications.find((x) => x.verification.id === id);
      if (!v) fail(404, 'NOT_FOUND');
      if (decision !== 'approved' && (!reason || reason.trim().length < 3)) fail(422, 'VALIDATION_ERROR', { reason: ['The reason field must be at least 3 characters.'] });
      if (v.verification.status !== 'pending') fail(409, 'HTTP_ERROR');
      const now = new Date().toISOString();
      v.verification.status = decision;
      v.verification.decided_at = now;
      v.verification.decision = { decision, reason: reason ?? null, reviewer_id: staff.id, decided_at: now };
      v.organization.verification_status = decision === 'approved' ? 'verified' : decision;
      log({
        event_type: 'organization.verification_decided', target_type: 'organization', target_id: v.organization.id,
        metadata: { decision }, before_values: { verification_status: 'pending' }, after_values: { verification_status: v.organization.verification_status },
      });
    },
    async image(url) {
      const staff = currentStaff();
      if (!can(staff.permissions, 'organizations.view') && !can(staff.permissions, 'organizations.review')) fail(403, 'FORBIDDEN');
      await delay(200);
      const org = db.verifications.map((v) => v.organization).find((o) => o.logo_url === url || o.cover_url === url);
      if (!org) fail(404, 'NOT_FOUND');
      return new Blob([officeImageSvg(org.commercial_name, org.cover_url === url ? 'cover' : 'logo')], { type: 'image/svg+xml' });
    },
  },

  requests: {
    async list({ status, assignedStaffId, unassigned, reference, noResponse, page }) {
      const staff = currentStaff();
      if (!can(staff.permissions, 'requests.view') && !seesAllRequests(staff)) fail(403, 'FORBIDDEN');
      await delay();
      const rows = db.requests
        .filter(({ request: r }) => seesAllRequests(staff) || r.assigned_staff?.id === staff.id)
        .filter(({ request: r }) => (!status || r.status === status)
          && (!assignedStaffId || r.assigned_staff?.id === assignedStaffId)
          && (!unassigned || !r.assigned_staff)
          && (!reference || r.reference === reference)
          && (noResponse === undefined || r.no_response === noResponse))
        .sort((a, b) => b.request.created_at.localeCompare(a.request.created_at))
        .map((r) => ({ ...r.request, offers_count: r.offers.length }));
      return paginate(rows, page, 25);
    },
    async get(id) {
      const { staff, r } = requestFor(id);
      await delay(150);
      const visible = (o: DemoRequest) => seesAllRequests(staff) || o.request.assigned_staff?.id === staff.id;
      return structuredClone({
        request: presentRequest(r),
        other_requests: db.requests.filter((o) => o.request.seeker.id === r.request.seeker.id && o !== r && visible(o))
          .sort((a, b) => b.request.created_at.localeCompare(a.request.created_at)).slice(0, 20)
          .map(({ request: o }) => ({ id: o.id, reference: o.reference, status: o.status, merged_into_id: o.closure?.merged_into_id ?? null, created_at: o.created_at })),
        merged_requests: db.requests.filter((o) => o.request.closure?.merged_into_id === r.request.id)
          .map(({ request: o }) => ({ id: o.id, reference: o.reference, merged_at: o.closure?.closed_at ?? null })),
        offers: [...r.offers].sort((a, b) => b.sent_at.localeCompare(a.sent_at)),
        timeline: r.timeline,
      });
    },
    async matches(id, page) {
      const { r } = requestFor(id);
      await delay();
      // Only accepted, open requests have matches; same purpose, best score first.
      if (!['searching', 'offers_received', 'viewing'].includes(r.request.status)) return paginate<RequestMatch>([], page, 25);
      const offered = new Set(r.offers.map((o) => o.listing_id));
      const rows = db.listings.filter((l) => l.purpose?.id === r.request.criteria.purpose_id)
        .map((listing, k) => ({ id: `${r.request.id}:${listing.id}`, matched_at: r.request.accepted_at ?? r.request.created_at, listing, score: Math.max(35, 96 - k * 9), already_offered: offered.has(listing.id) }));
      return paginate(rows, page, 25);
    },
    async accept(id) {
      const { staff, r } = requestFor(id, 'requests.accept');
      await delay();
      if (r.request.status !== 'pending_review') fail(409, 'INVALID_REQUEST_TRANSITION');
      const now = new Date().toISOString();
      if (!seesAllRequests(staff) && !r.request.assigned_staff) {
        r.request.assigned_staff = { id: staff.id, full_name: staff.full_name, assigned_at: now };
        event(r, staff, { event_type: 'request.assigned', payload: { assignee_id: staff.id, previous_assignee_id: null, claimed_on_accept: true }, visible_to_seeker: false });
      }
      r.request.accepted_at ??= now;
      moveRequest(r, staff, 'searching', { event_type: 'request.accepted' }, 'property_request.accepted');
      return presentRequest(r);
    },
    async reject(id, { reasonCode, note }) {
      const { staff, r } = requestFor(id, 'requests.reject');
      await delay();
      if (!reasonCode) fail(422, 'VALIDATION_ERROR', { reason_code: ['The reason code field is required.'] });
      if (reasonCode === 'other' && !note?.trim()) fail(422, 'VALIDATION_ERROR', { note: ['The note field is required when reason code is other.'] });
      requireNote('note', note, 500);
      if (r.request.status !== 'pending_review') fail(409, 'INVALID_REQUEST_TRANSITION');
      const now = new Date().toISOString();
      r.request.rejection = { reason_code: reasonCode, note: note ?? null, rejected_by: staff.id, rejected_at: now };
      moveRequest(r, staff, 'rejected', { event_type: 'request.rejected', payload: { reason_code: reasonCode, note: note ?? null } }, 'property_request.rejected');
      return presentRequest(r);
    },
    async merge(id, targetId) {
      const { staff, r: source } = requestFor(id, 'requests.merge');
      const target = scopedRequest(staff, targetId);
      await delay();
      if (source === target) fail(422, 'MERGE_SAME_REQUEST');
      if (source.request.seeker.id !== target.request.seeker.id) fail(422, 'MERGE_DIFFERENT_SEEKER');
      if (source.request.status !== 'pending_review') fail(409, 'MERGE_SOURCE_NOT_PENDING');
      if (!isOpenRequest(target.request.status)) fail(409, 'MERGE_TARGET_NOT_OPEN');
      source.request.closure = {
        reason: 'merged', note: null, closed_by: 'staff', closed_at: new Date().toISOString(),
        merged_into_id: target.request.id, merged_into_reference: target.request.reference,
      };
      moveRequest(source, staff, 'closed', { event_type: 'request.merged_into', payload: { target_request_id: target.request.id, target_reference: target.request.reference } }, 'property_request.merged');
      event(target, staff, { event_type: 'request.merged_from', payload: { source_request_id: source.request.id, source_reference: source.request.reference } });
      return { request: presentRequest(target), mergedRequest: presentRequest(source) };
    },
    async assign(id, staffId) {
      const { staff, r } = requestFor(id, 'requests.assign');
      await delay();
      const assignee = staffById(staffId);
      if (!assignee || assignee.status !== 'active' || (!can(assignee.permissions, 'requests.view') && !can(assignee.permissions, 'requests.view_all'))) {
        fail(422, 'ASSIGNEE_NOT_ELIGIBLE');
      }
      if (!isOpenRequest(r.request.status)) fail(409, 'INVALID_REQUEST_TRANSITION');
      const previous = r.request.assigned_staff?.id ?? null;
      if (previous === assignee.id) return presentRequest(r);
      r.request.assigned_staff = { id: assignee.id, full_name: assignee.full_name, assigned_at: new Date().toISOString() };
      event(r, staff, { event_type: 'request.assigned', payload: { assignee_id: assignee.id, previous_assignee_id: previous }, visible_to_seeker: false });
      log({ event_type: 'property_request.assigned', target_type: 'property_request', target_id: r.request.id, before_values: { assigned_staff_id: previous }, after_values: { assigned_staff_id: assignee.id } });
      return presentRequest(r);
    },
    async sendOffers(id, { listingIds, note }) {
      const { staff, r } = requestFor(id, 'offers.send');
      await delay();
      if (!listingIds.length || listingIds.length > 20 || new Set(listingIds).size !== listingIds.length) {
        fail(422, 'VALIDATION_ERROR', { listing_ids: ['Pick between 1 and 20 different listings.'] });
      }
      requireNote('note', note, 1000);
      if (!['searching', 'offers_received', 'viewing'].includes(r.request.status)) fail(409, 'OFFERS_NOT_ALLOWED');
      const already = new Set(r.offers.map((o) => o.listing_id));
      const fresh = listingIds.filter((l) => !already.has(l));
      const picked = fresh.map((l) => db.listings.find((x) => x.id === l));
      if (picked.some((l) => !l)) fail(422, 'LISTING_NOT_OFFERABLE');
      if (fresh.length) {
        const now = new Date().toISOString();
        const batch = randomUuid();
        const created = picked.map((listing) => ({
          id: randomUuid(), batch_id: batch, note: note ?? null, sent_at: now, is_available: true, response: null, response_reason_code: null,
          response_reason: null, responded_at: null, sender: { first_name: staff.full_name.split(' ')[0]! }, listing: listing!, listing_id: listing!.id, sent_by: staff.id,
        }));
        r.offers.push(...created);
        r.request.first_offer_at ??= now;
        if (r.request.accepted_at && r.request.first_offer_latency_seconds === null) {
          r.request.first_offer_latency_seconds = Math.round((Date.parse(now) - Date.parse(r.request.accepted_at)) / 1000);
        }
        const from = r.request.status;
        if (from === 'searching') r.request.status = 'offers_received';
        event(r, staff, { event_type: 'offer.sent', from_status: from, to_status: r.request.status, payload: { batch_id: batch, offer_ids: created.map((o) => o.id), listing_ids: fresh, note: note ?? null } });
        log({ event_type: 'property_request.offers_sent', target_type: 'property_request', target_id: r.request.id, metadata: { batch_id: batch, listing_ids: fresh } });
      }
      return { offers: structuredClone(r.offers.filter((o) => listingIds.includes(o.listing_id))), request: presentRequest(r) };
    },
    async close(id, { reason, note }) {
      const { staff, r } = requestFor(id, 'offers.send');
      await delay();
      if (!['found_via_inside', 'found_elsewhere', 'no_longer_searching'].includes(reason)) fail(422, 'VALIDATION_ERROR', { reason: ['The selected reason is invalid.'] });
      requireNote('note', note, 500);
      if (r.request.status === 'rejected') fail(409, 'INVALID_REQUEST_TRANSITION');
      if (r.request.status === 'closed') return presentRequest(r);
      r.request.closure = { reason, note: note ?? null, closed_by: 'staff', closed_at: new Date().toISOString(), merged_into_id: null, merged_into_reference: null };
      moveRequest(r, staff, 'closed', { event_type: 'request.closed', payload: { reason, closed_by: 'staff' } }, 'property_request.closed');
      return presentRequest(r);
    },
    async addNote(id, body) {
      const { staff, r } = requestFor(id);
      await delay(150);
      if (!body.trim()) fail(422, 'VALIDATION_ERROR', { body: ['The body field is required.'] });
      requireNote('body', body, 2000);
      const recorded = event(r, staff, { event_type: 'note.added', payload: { body }, visible_to_seeker: false });
      log({ event_type: 'property_request.note_added', target_type: 'property_request', target_id: r.request.id });
      return structuredClone(recorded);
    },
    async revealSeekerPhone(id, purpose) {
      // No requests.view on this route, but the record scope still applies.
      const { staff, r } = requestFor(id, 'sensitive_data.reveal');
      await delay(200);
      if (purpose.trim().length < 3 || purpose.length > 300) fail(422, 'VALIDATION_ERROR', { purpose: ['The purpose field must be between 3 and 300 characters.'] });
      db.accessLogs.unshift({
        id: randomUuid(), actor_type: 'staff_user', actor_id: staff.id, target_type: 'customer', target_id: r.request.seeker.id, field: 'phone',
        purpose: `Property request ${r.request.reference}: ${purpose}`, request_id: randomUuid(), occurred_at: new Date().toISOString(),
      });
      log({ event_type: 'customer.phone_revealed', target_type: 'customer', target_id: r.request.seeker.id });
      event(r, staff, { event_type: 'seeker_phone.revealed', visible_to_seeker: false });
      return { phone: PHONES(r.request.seeker.id) };
    },
  },

  staff: {
    async list({ status, search, page, perPage } = {}) {
      authorize('staff.view');
      await delay(120);
      const term = search?.trim().toLowerCase();
      const rows = TEAM.map(staffMember)
        .filter((m) => (!status || m.status === status) && (!term || m.username.includes(term) || m.full_name.toLowerCase().includes(term)))
        .sort((a, b) => a.username.localeCompare(b.username));
      return paginate(rows, page, perPage ?? 20);
    },
  },

  catalog: {
    async list(resource, { regionId } = {}) {
      await delay(100);
      const rows = CATALOG[resource].filter((c) => !regionId || c.region_id === regionId);
      return structuredClone(rows);
    },
  },

  audit: {
    async actions({ page, event_type, actor_id, target_type, target_id, from, to }) {
      authorize('audit.view');
      if (from && to && to < from) fail(422, 'VALIDATION_ERROR', { to: ['The to must be a date after or equal to from.'] });
      await delay();
      return paginate(db.auditLogs.filter((e) => (!event_type || e.event_type === event_type) && (!actor_id || e.actor_id === actor_id)
        && (!target_type || e.target_type === target_type) && (!target_id || e.target_id === target_id) && inDays(e.occurred_at, from, to)), page, 25);
    },
    async access({ page, actor_id, target_type, target_id, field, from, to }) {
      authorize('audit.view');
      if (from && to && to < from) fail(422, 'VALIDATION_ERROR', { to: ['The to must be a date after or equal to from.'] });
      await delay();
      return paginate(db.accessLogs.filter((e) => (!actor_id || e.actor_id === actor_id) && (!target_type || e.target_type === target_type)
        && (!target_id || e.target_id === target_id) && (!field || e.field === field) && inDays(e.occurred_at, from, to)), page, 25);
    },
    async exportActions() {
      authorize('audit.view');
      if (!can(currentStaff().permissions, 'audit.export')) fail(403, 'FORBIDDEN');
      await delay();
      return { blob: new Blob(['occurred_at,event_type\n'], { type: 'text/csv;charset=utf-8' }), filename: 'audit-logs.csv', truncated: false };
    },
    async exportAccess() {
      authorize('audit.view');
      if (!can(currentStaff().permissions, 'audit.export')) fail(403, 'FORBIDDEN');
      await delay();
      return { blob: new Blob(['occurred_at,field\n'], { type: 'text/csv;charset=utf-8' }), filename: 'sensitive-access-logs.csv', truncated: false };
    },
  },
};
