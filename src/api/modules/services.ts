/** Add-on service requests and service types (§24). */
import type { Paginated } from '@/domain/types';
import { del, get, items, list, patch, post } from '../transport';
import { authorize, delay, emptyPage, fail, invalid, uuid } from '../mock/kit';

export type ServiceStatus = 'new' | 'contacted' | 'scheduled' | 'executed' | 'cancelled';

export interface ServiceType {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price: { amount: string; currency: string } | null;
  is_active: boolean;
  display_order: number;
}

/**
 * POST/PATCH /admin/service-types body (§24.9–24.10). A price needs both amount and currency;
 * null for either clears the whole price, and the app then shows "set on contact".
 */
export interface ServiceTypeInput {
  code?: string;
  name_ar?: string;
  name_en?: string;
  description_ar?: string | null;
  description_en?: string | null;
  /** Up to 4 decimal places, ≥ 0. */
  price_amount?: string | null;
  /** ^[A-Z]{3}$ */
  price_currency?: string | null;
  is_active?: boolean;
  display_order?: number;
}

export interface StaffServiceRequest {
  id: string;
  reference: string;
  status: ServiceStatus;
  status_label_ar: string;
  status_label_en: string;
  allowed_transitions: ServiceStatus[];
  service_type: { id: string; code: string; name_ar: string; name_en: string };
  requester: { id: string; display_name: string | null; phone_masked: string | null };
  listing_id: string | null;
  region: { id: string; name_ar: string; name_en: string } | null;
  note: string | null;
  preferred_contact_time: string | null;
  assigned_staff: { id: string; full_name: string } | null;
  assigned_at: string | null;
  contacted_at: string | null;
  scheduled_at: string | null;
  executed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: 'customer' | 'staff' | null;
  cancellation_reason: string | null;
  created_at: string;
  updated_at: string;
  timeline?: { id: string; from_status: ServiceStatus | null; to_status: ServiceStatus; actor_type: string; actor_id: string | null; note: string | null; occurred_at: string }[];
  notes?: { id: string; staff_id: string; body: string; created_at: string }[];
}

export interface ServicesApi {
  list(params?: { status?: ServiceStatus; assigned?: string; service_type_id?: string; page?: number; per_page?: number }): Promise<Paginated<StaffServiceRequest>>;
  get(id: string): Promise<StaffServiceRequest>;
  claim(id: string): Promise<StaffServiceRequest>;
  assign(id: string, staff_id: string): Promise<StaffServiceRequest>;
  setStatus(id: string, input: { status: Exclude<ServiceStatus, 'new'>; scheduled_at?: string; note?: string }): Promise<StaffServiceRequest>;
  reschedule(id: string, scheduled_at: string, reason: string): Promise<StaffServiceRequest>;
  addNote(id: string, body: string): Promise<{ id: string; staff_id: string; body: string; created_at: string }>;
  revealPhone(id: string, purpose: string): Promise<{ service_request_id: string; phone: string }>;
  types(): Promise<ServiceType[]>;
  createType(input: ServiceTypeInput & { code: string; name_ar: string; name_en: string }): Promise<ServiceType>;
  updateType(id: string, input: ServiceTypeInput): Promise<ServiceType>;
  /** 409 SERVICE_TYPE_IN_USE when the type has requests: deactivate it instead. */
  deleteType(id: string): Promise<void>;
}

const one = async (p: Promise<{ service_request: StaffServiceRequest }>) => (await p).service_request;
const missing = (): never => fail(404, 'NOT_FOUND');

/** The seeded catalog (§24.8); `inspection` stands for a type that already has requests. */
let mockTypes: ServiceType[] = ([
  ['social_media_marketing', 'تسويق عبر وسائل التواصل', 'Social media marketing', null],
  ['inspection', 'كشف ومعاينة', 'Inspection and viewing', { amount: '25.0000', currency: 'USD' }],
  ['legal_consultation', 'استشارة قانونية', 'Legal consultation', { amount: '40.0000', currency: 'USD' }],
  ['professional_photography', 'تصوير احترافي', 'Professional photography', null],
] as const).map(([code, name_ar, name_en, price], i) => ({
  id: `00000000-0000-4000-8000-${String(910_000_000_000 + i)}`, code, name_ar, name_en,
  description_ar: null, description_en: null, price: price ? { ...price } : null, is_active: true, display_order: i + 1,
}));

function applyType(current: ServiceType, input: ServiceTypeInput): ServiceType {
  const { price_amount, price_currency, ...rest } = input;
  const next: ServiceType = { ...current, ...rest };
  if (price_amount === null || price_currency === null) next.price = null;
  else if (price_amount !== undefined && price_currency !== undefined) next.price = { amount: Number(price_amount).toFixed(4), currency: price_currency };
  return next;
}

export const servicesHttp: ServicesApi = {
  list: (params) => list('/service-requests', params),
  get: async (id) => (await get<{ service_request: StaffServiceRequest }>(`/service-requests/${id}`)).service_request,
  claim: (id) => one(post(`/service-requests/${id}/claim`)),
  assign: (id, staff_id) => one(post(`/service-requests/${id}/assign`, { staff_id })),
  setStatus: (id, input) => one(post(`/service-requests/${id}/status`, input)),
  reschedule: (id, scheduled_at, reason) => one(post(`/service-requests/${id}/reschedule`, { scheduled_at, reason })),
  addNote: async (id, body) => (await post<{ note: { id: string; staff_id: string; body: string; created_at: string } }>(`/service-requests/${id}/notes`, { body })).note,
  revealPhone: (id, purpose) => post(`/service-requests/${id}/requester-phone/reveal`, { purpose }),
  types: () => items('/service-types'),
  createType: async (input) => (await post<{ service_type: ServiceType }>('/service-types', input)).service_type,
  updateType: async (id, input) => (await patch<{ service_type: ServiceType }>(`/service-types/${id}`, input)).service_type,
  deleteType: async (id) => { await del(`/service-types/${id}`); },
};

export const servicesMock: ServicesApi = {
  list: (p) => emptyPage(p?.page, p?.per_page, 'service_requests.view', 'service_requests.view_all'),
  get: async () => { authorize('service_requests.view', 'service_requests.view_all'); await delay(); return missing(); },
  claim: async () => { authorize('service_requests.update'); await delay(); return missing(); },
  assign: async () => { authorize('service_requests.assign'); await delay(); return missing(); },
  setStatus: async () => { authorize('service_requests.update'); await delay(); return missing(); },
  reschedule: async () => { authorize('service_requests.update'); await delay(); return missing(); },
  addNote: async () => { authorize('service_requests.update'); await delay(); return missing(); },
  revealPhone: async () => { authorize('sensitive_data.reveal'); await delay(); return missing(); },
  types: async () => {
    authorize('service_catalog.manage', 'service_requests.view', 'service_requests.view_all'); await delay();
    return structuredClone([...mockTypes].sort((a, b) => a.display_order - b.display_order));
  },
  createType: async (input) => {
    authorize('service_catalog.manage'); await delay();
    if (mockTypes.some((st) => st.code === input.code)) invalid('code', 'The code has already been taken.');
    const created = applyType({
      id: uuid(), code: input.code, name_ar: input.name_ar, name_en: input.name_en, description_ar: null, description_en: null,
      price: null, is_active: true, display_order: 0,
    }, input);
    mockTypes.push(created);
    return structuredClone(created);
  },
  updateType: async (id, input) => {
    authorize('service_catalog.manage'); await delay();
    const current = mockTypes.find((st) => st.id === id) ?? missing();
    if (input.code && mockTypes.some((st) => st.code === input.code && st.id !== id)) invalid('code', 'The code has already been taken.');
    const next = applyType(current, input);
    mockTypes = mockTypes.map((st) => (st.id === id ? next : st));
    return structuredClone(next);
  },
  deleteType: async (id) => {
    authorize('service_catalog.manage'); await delay();
    const current = mockTypes.find((st) => st.id === id) ?? missing();
    if (current.code === 'inspection') fail(409, 'SERVICE_TYPE_IN_USE');
    mockTypes = mockTypes.filter((st) => st.id !== id);
  },
};
