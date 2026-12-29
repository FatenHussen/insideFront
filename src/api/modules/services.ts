/** Add-on service requests and service types (§24). */
import type { Paginated } from '@/domain/types';
import { del, get, items, list, patch, post } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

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
  createType(input: Partial<ServiceType> & { code: string; name_ar: string; name_en: string; price_amount?: string | null; price_currency?: string | null }): Promise<ServiceType>;
  updateType(id: string, input: Record<string, unknown>): Promise<ServiceType>;
  deleteType(id: string): Promise<void>;
}

const one = async (p: Promise<{ service_request: StaffServiceRequest }>) => (await p).service_request;
const missing = (): never => fail(404, 'NOT_FOUND');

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
  types: async () => { authorize('service_catalog.manage', 'service_requests.view', 'service_requests.view_all'); await delay(); return []; },
  createType: async () => { authorize('service_catalog.manage'); await delay(); return missing(); },
  updateType: async () => { authorize('service_catalog.manage'); await delay(); return missing(); },
  deleteType: async () => { authorize('service_catalog.manage'); await delay(); },
};
