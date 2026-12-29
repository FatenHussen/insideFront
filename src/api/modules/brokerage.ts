/** Inquiries, deals, commissions, brokerage terms and monthly reports (§17, §23). */
import type { Paginated } from '@/domain/types';
import type { DownloadedFile } from '../transport';
import { del, file, get, list, patch, post } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export type InquiryStage = 'new' | 'contacted' | 'viewing' | 'negotiation' | 'deal' | 'closed_without_deal';

export interface InquiryActivity {
  id: string;
  type: string;
  from_stage: string | null;
  to_stage: string | null;
  channel: string | null;
  note: string | null;
  actor_type: string;
  actor_id: string | null;
  assigned_staff_id: string | null;
  occurred_at: string;
}

export interface CommissionCollection {
  id: string;
  amount: string;
  collected_on: string;
  method_note: string;
  recorded_by: string;
  recorded_at: string;
  reversed_at: string | null;
  reversed_by: string | null;
  reversal_reason: string | null;
}

export interface Commission {
  id: string;
  deal_id: string;
  inquiry_id: string;
  amount: string;
  currency: string;
  status: 'due' | 'partially_collected' | 'collected';
  collected_amount: string;
  remaining_amount: string;
  collections: CommissionCollection[];
  adjustments: { id: string; old_amount: string; new_amount: string; reason: string; adjusted_by: string; adjusted_at: string }[];
}

export interface StaffInquiry {
  id: string;
  listing: { id: string; reference: string };
  seeker: { id: string; display_name?: string | null; phone_masked?: string | null };
  owner?: { id: string; display_name: string | null; phone_masked: string | null };
  channel: string;
  stage: InquiryStage;
  next_stage: InquiryStage | null;
  can_record_deal: boolean;
  assigned_staff: { id: string; full_name: string } | null;
  assigned_at: string | null;
  contact_count: number;
  last_contacted_at: string | null;
  stage_changed_at: string | null;
  closed_at: string | null;
  close_reason: string | null;
  created_at: string;
  deal?: { id: string; deal_value: string; currency: string; deal_date: string; note: string | null } | null;
  commission?: Commission | null;
  timeline?: InquiryActivity[];
}

export interface TermsVersion {
  id: string;
  version_number: number;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  status: 'draft' | 'published' | 'retired';
  body_hash: string;
  /** UC-47: YYYY-MM-DD shown with the terms; optional on a draft, set to the publication day if empty. */
  effective_on: string | null;
  published_at: string | null;
  retired_at: string | null;
  /** List and show only; create, update and publish responses leave it out. */
  consents_count?: number;
}

/** POST /brokerage-terms and PATCH /brokerage-terms/{id} (§17.2, §17.4). */
export interface TermsInput {
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  /** YYYY-MM-DD, today or later, or null. */
  effective_on?: string | null;
}

export interface ConsentHit {
  id: string;
  terms_version_id: string;
  version_number: number;
  accepted_body_hash: string;
  accepted_at: string;
  user_id: string;
  accepted_ip: string | null;
  accepted_user_agent: string | null;
  owner?: { id: string; display_name: string | null; phone_masked: string | null } | null;
  listings?: { id: string; reference: string }[];
}

export interface MonthlyReport {
  month: string;
  currencies: string[];
  employees: {
    staff_id: string;
    staff_name: string | null;
    inquiries_assigned: number;
    deals_count: number;
    deal_value: Record<string, string>;
    commissions_due: Record<string, string>;
    commissions_collected: Record<string, string>;
  }[];
  totals: {
    inquiries_assigned: number;
    deals_count: number;
    deal_value: Record<string, string>;
    commissions_due: Record<string, string>;
    commissions_collected: Record<string, string>;
  };
}

export interface BrokerageApi {
  inquiries(params?: { stage?: InquiryStage; assignment?: 'mine' | 'unassigned'; listing_id?: string; open?: boolean; page?: number; per_page?: number }): Promise<Paginated<StaffInquiry>>;
  inquiry(id: string): Promise<StaffInquiry>;
  assign(id: string, staff_id: string, note?: string): Promise<StaffInquiry>;
  setStage(id: string, input: { stage: InquiryStage; note?: string; reason?: string }): Promise<StaffInquiry>;
  addNote(id: string, note: string): Promise<InquiryActivity>;
  recordDeal(id: string, input: { deal_value: string; currency: 'SYP' | 'USD'; deal_date: string; note?: string }): Promise<StaffInquiry>;
  recordCommission(id: string, input: { amount: string; currency: 'SYP' | 'USD' }): Promise<Commission>;
  collectCommission(id: string, input: { collected_at: string; method_note: string; amount?: string }): Promise<Commission>;
  adjustCommission(id: string, amount: string, reason: string): Promise<Commission>;
  reverseCollection(inquiryId: string, collectionId: string, reason: string): Promise<Commission>;
  revealSeeker(id: string, purpose: string): Promise<{ phone: string }>;
  revealOwner(id: string, purpose: string): Promise<{ phone: string }>;
  monthlyReport(month: string): Promise<MonthlyReport>;
  exportMonthly(month: string): Promise<DownloadedFile>;
  terms(params?: { status?: TermsVersion['status']; page?: number; per_page?: number }): Promise<Paginated<TermsVersion>>;
  termsVersion(id: string): Promise<TermsVersion>;
  createTerms(input: TermsInput): Promise<TermsVersion>;
  updateTerms(id: string, input: Partial<TermsInput>): Promise<TermsVersion>;
  deleteTerms(id: string): Promise<void>;
  publishTerms(id: string): Promise<TermsVersion>;
  consents(versionId: string, params?: { page?: number; per_page?: number }): Promise<Paginated<ConsentHit>>;
  searchConsents(params?: { user_id?: string; listing_id?: string; listing_reference?: string; terms_version_id?: string; page?: number; per_page?: number }): Promise<Paginated<ConsentHit>>;
}

const inquiryOf = async (p: Promise<{ inquiry: StaffInquiry }>) => (await p).inquiry;
const commissionOf = async (p: Promise<{ commission: Commission }>) => (await p).commission;
const termsOf = async (p: Promise<{ terms_version: TermsVersion }>) => (await p).terms_version;
const missing = (): never => fail(404, 'NOT_FOUND');

export const brokerageHttp: BrokerageApi = {
  inquiries: (params) => list('/inquiries', { ...params, open: params?.open === undefined ? undefined : params.open }),
  inquiry: async (id) => (await get<{ inquiry: StaffInquiry }>(`/inquiries/${id}`)).inquiry,
  assign: (id, staff_id, note) => inquiryOf(post(`/inquiries/${id}/assign`, { staff_id, ...(note ? { note } : {}) })),
  setStage: (id, input) => inquiryOf(post(`/inquiries/${id}/stage`, input)),
  addNote: async (id, note) => (await post<{ activity: InquiryActivity }>(`/inquiries/${id}/notes`, { note })).activity,
  recordDeal: async (id, input) => (await post<{ inquiry: StaffInquiry }>(`/inquiries/${id}/deal`, input)).inquiry,
  recordCommission: (id, input) => commissionOf(post(`/inquiries/${id}/commission`, input)),
  collectCommission: (id, input) => commissionOf(post(`/inquiries/${id}/commission/collect`, input)),
  adjustCommission: (id, amount, reason) => commissionOf(post(`/inquiries/${id}/commission/adjust`, { amount, reason })),
  reverseCollection: (inquiryId, collectionId, reason) => commissionOf(post(`/inquiries/${inquiryId}/commission/collections/${collectionId}/reverse`, { reason })),
  revealSeeker: (id, purpose) => post(`/inquiries/${id}/seeker/reveal`, { purpose }),
  revealOwner: (id, purpose) => post(`/inquiries/${id}/owner/reveal`, { purpose }),
  monthlyReport: async (month) => (await get<{ report: MonthlyReport }>('/brokerage-reports/monthly', { month })).report,
  exportMonthly: (month) => file('/brokerage-reports/monthly/export', { month }, `brokerage-report-${month}.csv`),
  terms: (params) => list('/brokerage-terms', params),
  termsVersion: async (id) => (await get<{ terms_version: TermsVersion }>(`/brokerage-terms/${id}`)).terms_version,
  createTerms: (input) => termsOf(post('/brokerage-terms', input)),
  updateTerms: (id, input) => termsOf(patch(`/brokerage-terms/${id}`, input)),
  deleteTerms: async (id) => { await del(`/brokerage-terms/${id}`); },
  publishTerms: (id) => termsOf(post(`/brokerage-terms/${id}/publish`)),
  consents: (versionId, params) => list(`/brokerage-terms/${versionId}/consents`, params),
  searchConsents: (params) => list('/brokerage-terms/consents', params),
};

export const brokerageMock: BrokerageApi = {
  inquiries: (p) => emptyPage(p?.page, p?.per_page, 'inquiries.view', 'inquiries.view_all', 'inquiries.assign'),
  inquiry: async () => { authorize('inquiries.view', 'inquiries.view_all', 'inquiries.assign'); await delay(); return missing(); },
  assign: async () => { authorize('inquiries.assign'); await delay(); return missing(); },
  setStage: async () => { authorize('inquiries.update'); await delay(); return missing(); },
  addNote: async () => { authorize('inquiries.update'); await delay(); return missing(); },
  recordDeal: async () => { authorize('deals.create'); await delay(); return missing(); },
  recordCommission: async () => { authorize('commissions.record'); await delay(); return missing(); },
  collectCommission: async () => { authorize('commissions.collect'); await delay(); return missing(); },
  adjustCommission: async () => { authorize('commissions.adjust'); await delay(); return missing(); },
  reverseCollection: async () => { authorize('commissions.adjust'); await delay(); return missing(); },
  revealSeeker: async () => { authorize('sensitive_data.reveal'); await delay(); return missing(); },
  revealOwner: async () => { authorize('sensitive_data.reveal'); await delay(); return missing(); },
  monthlyReport: async (month) => {
    authorize('brokerage_reports.view'); await delay();
    return { month, currencies: ['SYP', 'USD'], employees: [], totals: { inquiries_assigned: 0, deals_count: 0, deal_value: {}, commissions_due: {}, commissions_collected: {} } };
  },
  exportMonthly: async () => { authorize('brokerage_reports.view', 'brokerage_reports.export'); await delay(); return missing(); },
  terms: (p) => emptyPage(p?.page, p?.per_page, 'brokerage_terms.view'),
  termsVersion: async () => { authorize('brokerage_terms.view'); await delay(); return missing(); },
  createTerms: async () => { authorize('brokerage_terms.manage'); await delay(); return missing(); },
  updateTerms: async () => { authorize('brokerage_terms.manage'); await delay(); return missing(); },
  deleteTerms: async () => { authorize('brokerage_terms.manage'); await delay(); },
  publishTerms: async () => { authorize('brokerage_terms.publish'); await delay(); return missing(); },
  consents: (_id, p) => emptyPage(p?.page, p?.per_page ?? 50, 'brokerage_terms.view'),
  searchConsents: (p) => emptyPage(p?.page, p?.per_page, 'brokerage_terms.view'),
};
