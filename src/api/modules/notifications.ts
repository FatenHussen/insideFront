/** Staff notifications and sidebar counters (§26). */
import type { Paginated } from '@/domain/types';
import { get, post } from '../transport';
import { authorize, delay, find, now, paginate } from '../mock/kit';

export interface InboxNotification {
  id: string;
  type: string;
  category: 'marketing' | 'operational';
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  data: Record<string, unknown>;
  actions: unknown[];
  read_at: string | null;
  created_at: string;
}

export interface NotificationList extends Paginated<InboxNotification> {
  unread_count: number;
}

export type NavCounters = Partial<Record<string, number>>;

export interface NotificationsApi {
  list(params?: { unread_only?: boolean; page?: number; per_page?: number }): Promise<NotificationList>;
  markRead(id: string): Promise<InboxNotification>;
  markAllRead(): Promise<{ marked_read: number }>;
  counters(): Promise<NavCounters>;
}

export const notificationsHttp: NotificationsApi = {
  async list(params) {
    const data = await get<{ items: InboxNotification[]; unread_count: number; pagination: Paginated<unknown>['meta'] }>('/notifications', params);
    return { data: data.items, meta: data.pagination, unread_count: data.unread_count };
  },
  markRead: async (id) => (await post<{ notification: InboxNotification }>(`/notifications/${id}/read`)).notification,
  markAllRead: () => post('/notifications/read-all'),
  counters: async () => (await get<{ counters: NavCounters }>('/notifications/counters')).counters,
};

const demo: InboxNotification[] = [
  {
    id: 'n1', type: 'request.pending', category: 'operational',
    title: { ar: 'طلب بانتظار المراجعة', en: 'Request awaiting review' },
    body: { ar: 'طلب جديد في المزة يحتاج قراراً.', en: 'A new request in Mezzeh needs a decision.' },
    data: {}, actions: [], read_at: null, created_at: new Date(Date.now() - 18 * 60_000).toISOString(),
  },
  {
    id: 'n2', type: 'inquiry.unassigned', category: 'operational',
    title: { ar: 'استفسار بلا إسناد', en: 'Unassigned inquiry' },
    body: { ar: 'استفسار مفتوح ينتظر موظفاً.', en: 'An open inquiry is waiting for an owner.' },
    data: {}, actions: [], read_at: null, created_at: new Date(Date.now() - 52 * 60_000).toISOString(),
  },
  {
    id: 'n3', type: 'service.open', category: 'operational',
    title: { ar: 'طلب خدمة مفتوح', en: 'Open service request' },
    body: { ar: 'طلب تصوير لم يُسند بعد.', en: 'A photography request is still unassigned.' },
    data: {}, actions: [], read_at: new Date(Date.now() - 3 * 3_600_000).toISOString(), created_at: new Date(Date.now() - 5 * 3_600_000).toISOString(),
  },
];

export const notificationsMock: NotificationsApi = {
  async list(params = {}) {
    authorize();
    await delay();
    const rows = params.unread_only ? demo.filter((n) => !n.read_at) : demo;
    return { ...paginate(rows, params.page ?? 1, params.per_page ?? 20), unread_count: demo.filter((n) => !n.read_at).length };
  },
  async markRead(id) {
    authorize();
    await delay();
    const row = find(demo, id);
    row.read_at ??= now();
    return structuredClone(row);
  },
  async markAllRead() {
    authorize();
    await delay();
    let n = 0;
    for (const row of demo) if (!row.read_at) { row.read_at = now(); n += 1; }
    return { marked_read: n };
  },
  async counters() {
    authorize();
    await delay();
    return {
      unread_notifications: demo.filter((n) => !n.read_at).length,
      reviews_pending: 7,
      duplicates_pending: 2,
      reports_pending: 1,
      office_verifications_pending: 3,
      listing_contact_tasks: 4,
      property_requests_pending_review: 9,
      property_requests_new_responses: 2,
      property_requests_no_response: 1,
      inquiries_unassigned: 5,
      inquiries_assigned_open: 6,
      service_requests_unassigned: 3,
      service_requests_assigned_open: 2,
      investment_reviews_pending: 2,
      capability_requests_pending: 1,
    };
  },
};
