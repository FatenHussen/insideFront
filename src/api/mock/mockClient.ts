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
  AccessGrant, AuditEntry, Capabilities, OverviewMetrics, Paginated, PropertyRequest, ReviewQueue, StaffProfile,
} from '@/domain/types';
import { can } from '@/domain/rbac';
import { REQUEST_MACHINE, nextState } from '@/domain/stateMachines';
import { useSession } from '@/features/auth/sessionStore';
import {
  PHONES, REJECTION_REASONS, TEAM, makeListing, seedAudit, seedDuplicates, seedReports, seedRequests, seedTasks, seedVerifications,
} from './seed';

const CHALLENGE_TTL = 300;
const CLAIM_MINUTES = 15;

const db = {
  tasks: seedTasks(),
  reports: seedReports(),
  duplicates: seedDuplicates(),
  verifications: seedVerifications(),
  requests: seedRequests(),
  audit: seedAudit(),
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

function log(entry: Omit<AuditEntry, 'id' | 'at' | 'actor'>) {
  const id = (db.audit[0]?.id ?? 0) + 1;
  db.audit.unshift({ id, at: new Date().toISOString(), actor: currentStaff().full_name, ...entry });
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

function findRequest(id: number): PropertyRequest {
  const r = db.requests.find((x) => x.id === id);
  if (!r) fail(404, 'NOT_FOUND');
  return r;
}

// Seed one live claim held by another reviewer, so the "locked" state is visible.
db.tasks.filter((t) => t.task.claimed_by).forEach((t) => db.claims.set(t.task.id, { staffId: t.task.claimed_by!, token: randomToken(), expiresAt: Date.now() + 10 * 60_000 }));

const ACTION_LABEL: Record<string, string> = {
  accept_and_assign: 'قبول وإسناد طلب', reject: 'رفض طلب', merge: 'دمج طلب', send_offer: 'إرسال عروض',
  new_offer: 'إرسال عرض جديد', request_viewing: 'تسجيل طلب معاينة', material_edit: 'إعادة طلب للمراجعة', close: 'إغلاق طلب',
};

const STATE_LABEL: Record<string, string> = {
  in_review: 'قيد المراجعة', active_searching: 'نبحث لك', active_offers_sent: 'وصلتك عروض',
  active_viewing: 'معاينة', rejected: 'مرفوض', merged: 'مدموج', closed: 'مغلق',
};

const SECTIONS: { key: string; label: string; module: string; any: string[] }[] = [
  { key: 'staff', label: 'Staff', module: 'AccessControl', any: ['staff.view'] },
  { key: 'customers', label: 'Customers', module: 'Identity', any: ['customers.view'] },
  { key: 'organizations', label: 'Organizations', module: 'Organizations', any: ['organizations.view'] },
  { key: 'audit', label: 'Audit', module: 'Audit', any: ['audit.view'] },
];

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
        sections: SECTIONS.filter((s) => s.any.some((p) => can(staff.permissions, p))).map(({ any: _any, ...s }) => ({ ...s, actions: {} })),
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
      const label = { approve: 'قبول', reject: 'رفض', request_changes: 'طلب تعديل' }[decision];
      log({ kind: 'action', action: `${label} إعلان`, subject: detail.listing.reference, before: 'قيد المراجعة', after: label });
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
      log({ kind: 'action', action: decision === 'approved' ? 'توثيق مكتب' : 'رفض توثيق مكتب', subject: v.organization.commercial_name });
    },
  },

  requests: {
    async list({ scope, page }) {
      const staff = currentStaff();
      if (!can(staff.permissions, 'requests.view')) fail(403, 'FORBIDDEN');
      await delay();
      // Follow-up staff only see what is assigned to them, plus the review inbox (§3.9).
      const all = can(staff.permissions, 'requests.view_all');
      const visible = all ? db.requests : db.requests.filter((r) => r.state === 'in_review' || r.assignee?.id === staff.id);
      const rows = visible.filter((r) => {
        switch (scope) {
          case 'inbox': return r.state === 'in_review';
          case 'active': return r.state.startsWith('active_');
          case 'closed': return ['closed', 'rejected', 'merged'].includes(r.state);
          case 'mine': return r.assignee?.id === staff.id && r.state.startsWith('active_');
        }
      });
      return paginate(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), page, 20);
    },
    async get(id) { await delay(150); return structuredClone(findRequest(id)); },
    async matches(id) {
      await delay();
      const r = findRequest(id);
      return Array.from({ length: r.matchesCount }, (_, i) => ({
        listing: makeListing(id + i * 3, { state: 'published_visible', purpose: r.purpose, propertyType: r.propertyType, neighborhood: r.neighborhoods[i % r.neighborhoods.length]! }),
        score: Math.round((0.96 - i * 0.07) * 100) / 100,
      }));
    },
    async act(id, action, payload = {}) {
      const staff = currentStaff();
      const decisions: Record<string, string> = { accept_and_assign: 'requests.accept', reject: 'requests.reject', merge: 'requests.merge' };
      const permission = decisions[action] ?? 'offers.send';
      authorize(permission);
      if (action === 'accept_and_assign' && payload.assigneeId && payload.assigneeId !== staff.id) authorize('requests.assign');
      await delay();
      const r = findRequest(id);
      const to = nextState(REQUEST_MACHINE, r.state, action);
      if (!to) fail(409, 'HTTP_ERROR');
      if ((action === 'reject' || action === 'close') && !payload.reason?.trim()) fail(422, 'VALIDATION_ERROR', { reason: ['The reason field is required.'] });
      const isOffer = action === 'send_offer' || action === 'new_offer';
      if (isOffer && !payload.listingIds?.length) fail(422, 'VALIDATION_ERROR', { listingIds: ['Select at least one listing.'] });

      const before = r.state;
      const now = new Date().toISOString();
      r.state = to;
      if (action === 'accept_and_assign') {
        const assignee = staffById(payload.assigneeId ?? staff.id)!;
        r.assignee = { id: assignee.id, name: assignee.full_name };
        r.acceptedAt = now;
        r.timeline.push({ at: now, actor: staff.full_name, kind: 'state', text: `قُبل الطلب وأُسند إلى ${assignee.full_name}` });
      } else if (isOffer) {
        r.offersCount += payload.listingIds!.length;
        r.firstOfferAt ??= now;
        r.timeline.push({ at: now, actor: staff.full_name, kind: 'offer', text: `أُرسل ${payload.listingIds!.length} عروض${payload.note ? ` — ${payload.note}` : ''}` });
      } else {
        r.timeline.push({ at: now, actor: staff.full_name, kind: 'state', text: `${STATE_LABEL[before]} ← ${STATE_LABEL[to]}${payload.reason ? ` (${payload.reason})` : ''}` });
      }
      if (payload.note && !isOffer) r.timeline.push({ at: now, actor: staff.full_name, kind: 'note', text: payload.note });
      log({ kind: 'action', action: ACTION_LABEL[action] ?? action, subject: r.reference, before: STATE_LABEL[before], after: STATE_LABEL[to] });
      return structuredClone(r);
    },
    async assignees() {
      await delay(100);
      return TEAM.filter((m) => m.profile.roles.includes('follow_up'))
        .map(({ profile }) => ({ id: profile.id, name: profile.full_name, email: profile.email ?? '' }));
    },
  },

  pii: {
    async revealPhone(subject) {
      authorize('sensitive_data.reveal');
      await delay(200);
      const ref = subject.type === 'request' ? findRequest(subject.id).reference : `listing#${subject.id}`;
      log({ kind: 'access', action: subject.type === 'request' ? 'كشف رقم باحث' : 'كشف رقم مالك', subject: ref });
      return { phone: PHONES(subject.id) };
    },
  },

  audit: {
    async list({ kind, page }) {
      authorize('audit.view');
      await delay();
      return paginate(db.audit.filter((a) => a.kind === kind), page, 20);
    },
  },
};
