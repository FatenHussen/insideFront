/**
 * In-browser backend used until the Laravel API is ready (VITE_API_MODE=mock).
 *
 * It deliberately enforces the same rules the real API must enforce —
 * RBAC (403), review locks and illegal transitions (409), validation (422),
 * and audit logging — so the UI is built against realistic behaviour,
 * and this file doubles as an executable description of the backend contract.
 */
import type { ApiClient } from '../contract';
import { ApiError } from '../errors';
import type { AuditEntry, KpiSummary, Paginated, PropertyRequest, ReviewQueue, TeamMember } from '@/domain/types';
import { can, type Permission } from '@/domain/rbac';
import { REQUEST_MACHINE, nextState } from '@/domain/stateMachines';
import { useSession } from '@/features/auth/sessionStore';
import { PHONES, TEAM, makeListing, seedAudit, seedRequests, seedReview } from './seed';

const db = {
  review: seedReview(),
  requests: seedRequests(),
  audit: seedAudit(),
  challenges: new Map<string, number>(),
};

const delay = (ms = 250 + Math.random() * 250) => new Promise((r) => setTimeout(r, ms));

function currentUser(): TeamMember {
  const user = useSession.getState().session?.user;
  if (!user) throw new ApiError(401, 'Unauthenticated.');
  return user;
}

function authorize(permission: Permission): TeamMember {
  const user = currentUser();
  if (!can(user.role, permission)) throw new ApiError(403, 'This action is unauthorized.');
  return user;
}

function log(entry: Omit<AuditEntry, 'id' | 'at' | 'actor'>) {
  const id = (db.audit[0]?.id ?? 0) + 1;
  db.audit.unshift({ id, at: new Date().toISOString(), actor: currentUser().name, ...entry });
}

function paginate<T>(rows: T[], page = 1, perPage = 20): Paginated<T> {
  const start = (page - 1) * perPage;
  return {
    data: rows.slice(start, start + perPage),
    meta: { current_page: page, per_page: perPage, total: rows.length, last_page: Math.max(1, Math.ceil(rows.length / perPage)) },
  };
}

function findRequest(id: number): PropertyRequest {
  const r = db.requests.find((x) => x.id === id);
  if (!r) throw new ApiError(404, 'Not found.');
  return r;
}

const ACTION_LABEL: Record<string, string> = {
  accept_and_assign: 'قبول وإسناد طلب', reject: 'رفض طلب', merge: 'دمج طلب', send_offer: 'إرسال عروض',
  new_offer: 'إرسال عرض جديد', request_viewing: 'تسجيل طلب معاينة', material_edit: 'إعادة طلب للمراجعة', close: 'إغلاق طلب',
};

const STATE_LABEL: Record<string, string> = {
  in_review: 'قيد المراجعة', active_searching: 'نبحث لك', active_offers_sent: 'وصلتك عروض',
  active_viewing: 'معاينة', rejected: 'مرفوض', merged: 'مدموج', closed: 'مغلق',
};

export const mockClient: ApiClient = {
  auth: {
    async login(email, password) {
      await delay();
      const member = TEAM.find((m) => m.email === email.trim().toLowerCase() && m.password === password);
      if (!member) throw new ApiError(422, 'بيانات الدخول غير صحيحة.', { email: ['بيانات الدخول غير صحيحة.'] });
      const challengeId = crypto.randomUUID();
      db.challenges.set(challengeId, member.id);
      return { challengeId };
    },
    async verify(challengeId, code) {
      await delay();
      const memberId = db.challenges.get(challengeId);
      if (!memberId) throw new ApiError(410, 'انتهت صلاحية جلسة التحقق.');
      if (!/^\d{6}$/.test(code)) throw new ApiError(422, 'رمز التحقق غير صحيح.', { code: ['رمز التحقق من 6 أرقام.'] });
      db.challenges.delete(challengeId);
      const { password: _omit, ...user } = TEAM.find((m) => m.id === memberId)!;
      return { token: `mock.${user.id}.${Date.now()}`, user };
    },
    async me() { await delay(80); return currentUser(); },
    async logout() { await delay(80); },
  },

  kpis: {
    async summary(period) {
      authorize('kpis.view');
      await delay();
      const f = { '7d': 0.25, '30d': 1, '90d': 2.6, since_launch: 3.4 }[period];
      const v = (cur: number, prevRatio = 0.82) => ({ current: Math.round(cur * f), previous: Math.round(cur * f * prevRatio) });
      const days = { '7d': 7, '30d': 30, '90d': 90, since_launch: 120 }[period];
      const series = Array.from({ length: days }, (_, i) => ({
        date: new Date(Date.now() - (days - 1 - i) * 86_400_000).toISOString().slice(0, 10),
        count: Math.max(0, Math.round(2 + i * 0.045 + Math.sin(i / 2.3) * 1.6 + ((i * 7) % 3))),
      }));
      const summary: KpiSummary = {
        period,
        goals: { realRequests: { value: 412, target: 1000 }, paidOffices: { value: 23, target: 50 } },
        publishedListings: v(860, 0.9),
        inquiries: v(214),
        deals: v(17, 0.7),
        commissionsDueUsd: v(9800, 1.1),
        commissionsCollectedUsd: v(21400, 0.76),
        medianReviewMinutes: { current: 38, previous: 52 },
        medianFirstOfferHours: { current: 19, previous: 26 },
        trialConversionRate: { current: 41, previous: 33 },
        realRequestsSeries: series,
      };
      return summary;
    },
  },

  review: {
    async counts() {
      authorize('listings.review');
      await delay(120);
      const c = { new: 0, edited: 0, duplicate: 0, reported: 0, offices: 0 } as Record<ReviewQueue, number>;
      db.review.forEach((r) => c[r.queue]++);
      return c;
    },
    async list(queue, page) {
      authorize('listings.review');
      await delay();
      return paginate(db.review.filter((r) => r.queue === queue).sort((a, b) => a.submittedAt.localeCompare(b.submittedAt)), page);
    },
    async lock(id) {
      const user = authorize('listings.review');
      await delay(150);
      const item = db.review.find((r) => r.id === id);
      if (!item) throw new ApiError(404, 'Not found.');
      if (item.lockedBy && item.lockedBy.id !== user.id) throw new ApiError(409, `العنصر مفتوح الآن لدى ${item.lockedBy.name}.`);
      item.lockedBy = { id: user.id, name: user.name };
      return structuredClone(item);
    },
    async release(id) {
      const user = currentUser();
      const item = db.review.find((r) => r.id === id);
      if (item?.lockedBy?.id === user.id) item.lockedBy = null;
    },
    async decide(id, decision, reason) {
      const user = authorize('listings.review');
      await delay();
      const item = db.review.find((r) => r.id === id);
      if (!item) throw new ApiError(404, 'Not found.');
      if (item.lockedBy?.id !== user.id) throw new ApiError(409, 'يجب فتح العنصر قبل اتخاذ القرار.');
      if (decision !== 'approve' && !reason?.trim()) throw new ApiError(422, 'السبب مطلوب.', { reason: ['السبب مطلوب عند الرفض أو طلب التعديل.'] });
      db.review = db.review.filter((r) => r.id !== id);
      const label = { approve: 'قبول', reject: 'رفض', request_changes: 'طلب تعديل' }[decision];
      log({ kind: 'action', action: `${label} إعلان`, subject: item.listing.reference, before: 'قيد المراجعة', after: reason ? `${label}: ${reason}` : label });
    },
  },

  requests: {
    async list({ scope, page }) {
      const user = currentUser();
      if (!can(user.role, 'requests.decide') && !can(user.role, 'requests.offer')) throw new ApiError(403, 'This action is unauthorized.');
      await delay();
      // Follow-up staff only see what is assigned to them, plus the review inbox (§3.9).
      const visible = user.role === 'admin' ? db.requests : db.requests.filter((r) => r.state === 'in_review' || r.assignee?.id === user.id);
      const rows = visible.filter((r) => {
        switch (scope) {
          case 'inbox': return r.state === 'in_review';
          case 'active': return r.state.startsWith('active_');
          case 'closed': return ['closed', 'rejected', 'merged'].includes(r.state);
          case 'mine': return r.assignee?.id === user.id && r.state.startsWith('active_');
        }
      });
      return paginate(rows.sort((a, b) => a.createdAt.localeCompare(b.createdAt)), page);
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
      const user = currentUser();
      const perm: Permission = ['accept_and_assign', 'reject', 'merge'].includes(action) ? 'requests.decide' : 'requests.offer';
      authorize(perm);
      if (action === 'accept_and_assign' && payload.assigneeId && payload.assigneeId !== user.id) authorize('requests.assign');
      await delay();
      const r = findRequest(id);
      const to = nextState(REQUEST_MACHINE, r.state, action);
      if (!to) throw new ApiError(409, 'هذا الانتقال غير مسموح في حالة الطلب الحالية.');
      if ((action === 'reject' || action === 'close') && !payload.reason?.trim())
        throw new ApiError(422, 'السبب مطلوب.', { reason: ['السبب مطلوب.'] });
      const isOffer = action === 'send_offer' || action === 'new_offer';
      if (isOffer && !payload.listingIds?.length)
        throw new ApiError(422, 'اختر عقارًا واحدًا على الأقل.', { listingIds: ['اختر عقارًا واحدًا على الأقل.'] });

      const before = r.state;
      const now = new Date().toISOString();
      r.state = to;
      if (action === 'accept_and_assign') {
        const assignee = TEAM.find((m) => m.id === (payload.assigneeId ?? user.id))!;
        r.assignee = { id: assignee.id, name: assignee.name };
        r.acceptedAt = now;
        r.timeline.push({ at: now, actor: user.name, kind: 'state', text: `قُبل الطلب وأُسند إلى ${assignee.name}` });
      } else if (isOffer) {
        r.offersCount += payload.listingIds!.length;
        r.firstOfferAt ??= now;
        r.timeline.push({ at: now, actor: user.name, kind: 'offer', text: `أُرسل ${payload.listingIds!.length} عروض${payload.note ? ` — ${payload.note}` : ''}` });
      } else {
        r.timeline.push({ at: now, actor: user.name, kind: 'state', text: `${STATE_LABEL[before]} ← ${STATE_LABEL[to]}${payload.reason ? ` (${payload.reason})` : ''}` });
      }
      if (payload.note && !isOffer) r.timeline.push({ at: now, actor: user.name, kind: 'note', text: payload.note });
      log({ kind: 'action', action: ACTION_LABEL[action] ?? action, subject: r.reference, before: STATE_LABEL[before], after: STATE_LABEL[to] });
      return structuredClone(r);
    },
    async assignees() {
      await delay(100);
      return TEAM.filter((m) => m.role === 'followup').map(({ password: _p, ...m }) => m);
    },
  },

  pii: {
    async revealPhone(subject) {
      authorize('pii.phone.reveal');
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
      return paginate(db.audit.filter((a) => a.kind === kind), page);
    },
  },
};
