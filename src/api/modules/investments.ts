/** Projects, opportunities, reviews, interests and disclaimers, D3 gate (§30). */
import type { Paginated } from '@/domain/types';
import type { DownloadedFile } from '../transport';
import { blob, del, file, formData, get, list, patch, post, upload } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export const INVESTMENT_STATUSES = ['draft', 'pending_review', 'published', 'rejected', 'changes_requested'] as const;
export const REVIEW_SUBJECTS = ['project', 'progress_update', 'opportunity', 'opportunity_completion_update'] as const;
export const CONSTRUCTION_STATUSES = ['planned', 'under_construction', 'finishing', 'completed'] as const;
export const DELIVERY_PRECISIONS = ['day', 'month', 'quarter', 'year'] as const;
export const PROJECT_PAYMENT_METHODS = ['cash', 'installments', 'both'] as const;
export const UNIT_AVAILABILITIES = ['available', 'reserved', 'sold'] as const;
export const PROJECT_MEDIA_KINDS = ['current_state', 'render', 'plan'] as const;
export const OPPORTUNITY_KINDS = ['deal', 'collective_fund'] as const;
export const OPPORTUNITY_SECTORS = ['residential', 'commercial', 'agricultural', 'tourism'] as const;
export const START_PRECISIONS = ['day', 'month'] as const;
export const RETURN_PERIODS = ['annual', 'total'] as const;
export const OPPORTUNITY_FILE_KINDS = ['image', 'document'] as const;
export const CURRENCIES = ['USD', 'SYP'] as const;

export type Decision = 'approve' | 'reject' | 'request_changes';

type Name = { ar: string; en: string };
type Money = { amount: string; currency: string };

export interface MediaItem { id: string; mime_type: string; url: string }

export interface Disclaimer { id: string; version_number: number; body: Name; published_at: string; published_by?: string | null }

export interface ProgressUpdate {
  id: string;
  percentage: number;
  previous_percentage: number | null;
  note: string | null;
  images: MediaItem[];
  approved_at: string | null;
  status?: string;
  is_decrease?: boolean;
  decrease_reason?: string | null;
  decision_reason?: string | null;
  submitted_at?: string;
}

export interface ProjectUnit {
  id: string;
  unit_code: string | null;
  property_type?: { id: string; code: string; name: Name } | null;
  details: string;
  rooms: number | null;
  area_sqm: string;
  price: Money;
  availability: string;
}

export interface InvestmentProject {
  id: string;
  reference?: string | null;
  name: string;
  description?: string | null;
  location?: {
    region: { id: string; name: Name } | null;
    governorate?: { id: string; name: Name } | null;
    neighborhood: { id: string; name: Name } | null;
    address_line: string | null;
  };
  current_status_note?: string | null;
  construction_status?: string | null;
  completion_percentage: number;
  progress_updated_at?: string | null;
  delivery_date?: string;
  delivery_precision?: string;
  payment_method?: string;
  units?: ProjectUnit[];
  units_count?: number;
  available_units_count?: number;
  price_ranges?: { currency: string; min_price: string; max_price: string; unit_count: number }[];
  starting_price?: Money | null;
  cover_image_url?: string | null;
  media?: { current_state: MediaItem[]; renders: MediaItem[]; plans: MediaItem[] };
  timeline?: ProgressUpdate[];
  publisher?: { type: string; organization_id: string | null; name: string | null; contact_number?: string | null; verified: boolean; whatsapp?: string | null };
  disclaimer?: Disclaimer | null;
  published_at: string | null;
  share_url?: string;
  publisher_type: string;
  status: string;
  submission_version?: number;
  last_decision_reason?: string | null;
  submitted_at?: string | null;
  views_count?: number;
  progress_updates?: ProgressUpdate[];
}

export interface OpportunityFile {
  id: string;
  kind: string;
  is_public: boolean;
  original_name: string | null;
  mime_type: string;
  size_bytes: number | null;
  url: string;
}

export interface CompletionUpdate {
  id: string;
  completion_percentage: number;
  previous_percentage: number | null;
  note: string | null;
  status: string;
  decision_reason: string | null;
  submitted_at: string;
  decided_at: string | null;
}

export interface InvestmentOpportunity {
  id: string;
  reference?: string | null;
  title: string;
  kind: string;
  sector?: string | null;
  underlying_description?: string;
  region?: { id: string; name: Name } | null;
  total_cost?: Money;
  minimum_participation?: Money;
  collection_closes_on?: string;
  is_open?: boolean;
  closed_at?: string | null;
  investment_starts_on?: string;
  investment_starts_precision?: string;
  expected_return?: { percentage: string; max_percentage?: string | null; note: string | null; period: string | null; is_estimated: boolean };
  funds_return_on?: string;
  payback_months?: number | null;
  completion_percentage?: number;
  cover_image_url?: string | null;
  files?: OpportunityFile[];
  publisher?: { type: string; organization_id: string | null; name: string | null; verified: boolean };
  disclaimer?: Disclaimer | null;
  published_at?: string | null;
  status: string;
  publisher_type: string;
  submission_version?: number;
  last_decision_reason?: string | null;
  submitted_at?: string | null;
  close_reason?: string | null;
  interest_count?: number;
  views_count?: number;
  completion_updates?: CompletionUpdate[];
}

export interface InvestmentReview {
  id: string;
  subject_type: string;
  subject_id: string;
  submission_version?: number;
  project_id?: string | null;
  opportunity_id?: string | null;
  status: string;
  submitted_at: string;
  claimed_by?: string | null;
  claim_expires_at?: string | null;
  /** Claimed by another reviewer, or no longer open: decision buttons stay disabled. */
  read_only: boolean;
  decision?: Decision | null;
  decision_reason?: string | null;
  decided_at?: string | null;
  review_seconds?: number | null;
}

/** GET /investments/reviews/{task}: the task with its subject (§30.18). */
export interface ReviewTaskDetail {
  task: InvestmentReview;
  project?: InvestmentProject;
  opportunity?: InvestmentOpportunity;
  progress_update_id?: string;
  completion_update_id?: string;
}

export interface ReviewClaim { task: InvestmentReview; claim_token: string; claim_expires_at: string | null }

export interface InvestmentInterest {
  id: string;
  reference?: string | null;
  opportunity_id: string;
  seeker: { id: string; display_name: string | null; phone_masked: string | null } | null;
  expected_amount: Money | null;
  disclaimer_version_id: string | null;
  acknowledged_at: string;
  registered_at: string | null;
}

export interface UnitInput {
  unit_code?: string | null;
  details: string;
  rooms?: number | null;
  area_sqm: string;
  price_amount: string;
  price_currency: string;
  availability?: string;
}

/** §30.4 / §30.5: an INSIDE project draft (PATCH takes the same fields, each optional). */
export interface ProjectInput {
  name?: string;
  description?: string | null;
  region_id?: string;
  neighborhood_id?: string | null;
  address_line?: string | null;
  current_status_note?: string | null;
  construction_status?: string | null;
  completion_percentage?: number;
  delivery_date?: string;
  delivery_precision?: string;
  payment_method?: string;
  units?: UnitInput[];
}

/** §30.12 / §30.13: an INSIDE opportunity draft. */
export interface OpportunityInput {
  kind?: string;
  sector?: string | null;
  title?: string;
  underlying_description?: string;
  region_id?: string | null;
  currency?: string;
  total_cost_amount?: string;
  minimum_participation_amount?: string;
  collection_closes_on?: string;
  investment_starts_on?: string;
  investment_starts_precision?: string;
  expected_return_percentage?: string;
  expected_return_max_percentage?: string | null;
  expected_return_note?: string | null;
  return_period?: string | null;
  return_is_estimated?: boolean;
  funds_return_on?: string;
  completion_percentage?: number;
}

export interface ProgressUpdateInput {
  percentage: number;
  note: string;
  images: File[];
  confirm_decrease?: boolean;
  decrease_reason?: string | null;
}

type ListParams = { status?: string; publisher_type?: string; page?: number; per_page?: number };

export interface InvestmentsApi {
  projects(params?: ListParams): Promise<Paginated<InvestmentProject>>;
  project(id: string): Promise<InvestmentProject>;
  projectMedia(projectId: string, mediaId: string): Promise<Blob>;
  createProject(input: ProjectInput): Promise<InvestmentProject>;
  updateProject(id: string, input: ProjectInput): Promise<InvestmentProject>;
  addProjectMedia(id: string, kind: string, file: File): Promise<MediaItem>;
  removeProjectMedia(id: string, mediaId: string): Promise<void>;
  setUnitAvailability(id: string, unitId: string, availability: string): Promise<InvestmentProject>;
  publishProject(id: string): Promise<InvestmentProject>;
  addProgressUpdate(id: string, input: ProgressUpdateInput): Promise<InvestmentProject>;
  opportunities(params?: ListParams): Promise<Paginated<InvestmentOpportunity>>;
  opportunity(id: string): Promise<InvestmentOpportunity>;
  opportunityFile(opportunityId: string, fileId: string): Promise<Blob>;
  createOpportunity(input: OpportunityInput): Promise<InvestmentOpportunity>;
  updateOpportunity(id: string, input: OpportunityInput): Promise<InvestmentOpportunity>;
  addOpportunityFile(id: string, kind: string, file: File, isPublic: boolean): Promise<{ id: string; kind: string; is_public: boolean; url: string }>;
  removeOpportunityFile(id: string, fileId: string): Promise<void>;
  publishOpportunity(id: string): Promise<InvestmentOpportunity>;
  reviews(params?: { subject_type?: string; status?: string; page?: number; per_page?: number }): Promise<Paginated<InvestmentReview>>;
  review(id: string): Promise<ReviewTaskDetail>;
  claimReview(id: string): Promise<ReviewClaim>;
  releaseReview(id: string): Promise<InvestmentReview>;
  decideReview(id: string, input: { decision: Decision; claim_token: string; reason?: string | null }): Promise<InvestmentReview>;
  interests(params?: { opportunity_id?: string; page?: number; per_page?: number }): Promise<Paginated<InvestmentInterest>>;
  exportInterests(opportunity_id: string, purpose: string): Promise<DownloadedFile>;
  revealInterestPhone(id: string, purpose: string): Promise<{ phone: string }>;
  disclaimers(): Promise<{ current_version_id: string | null; items: Disclaimer[] }>;
  publishDisclaimer(body_ar: string, body_en: string): Promise<unknown>;
}

const missing = (): never => fail(404, 'NOT_FOUND');

export const investmentsHttp: InvestmentsApi = {
  projects: (params) => list('/investments/projects', params),
  project: async (id) => (await get<{ project: InvestmentProject }>(`/investments/projects/${id}`)).project,
  projectMedia: (projectId, mediaId) => blob(`/investments/projects/${projectId}/media/${mediaId}`),
  createProject: async (input) => (await post<{ project: InvestmentProject }>('/investments/projects', input)).project,
  updateProject: async (id, input) => (await patch<{ project: InvestmentProject }>(`/investments/projects/${id}`, input)).project,
  addProjectMedia: async (id, kind, file) => (await upload<{ media: MediaItem }>('POST', `/investments/projects/${id}/media`, formData({ kind, file }))).media,
  removeProjectMedia: async (id, mediaId) => { await del(`/investments/projects/${id}/media/${mediaId}`); },
  setUnitAvailability: async (id, unitId, availability) => (await patch<{ project: InvestmentProject }>(`/investments/projects/${id}/units/${unitId}`, { availability })).project,
  publishProject: async (id) => (await post<{ project: InvestmentProject }>(`/investments/projects/${id}/publish`)).project,
  addProgressUpdate: async (id, input) => (await upload<{ project: InvestmentProject }>('POST', `/investments/projects/${id}/progress-updates`, formData({
    percentage: input.percentage,
    note: input.note,
    images: input.images,
    confirm_decrease: input.confirm_decrease,
    decrease_reason: input.decrease_reason,
  }))).project,
  opportunities: (params) => list('/investments/opportunities', params),
  opportunity: async (id) => (await get<{ opportunity: InvestmentOpportunity }>(`/investments/opportunities/${id}`)).opportunity,
  opportunityFile: (opportunityId, fileId) => blob(`/investments/opportunities/${opportunityId}/files/${fileId}`),
  createOpportunity: async (input) => (await post<{ opportunity: InvestmentOpportunity }>('/investments/opportunities', input)).opportunity,
  updateOpportunity: async (id, input) => (await patch<{ opportunity: InvestmentOpportunity }>(`/investments/opportunities/${id}`, input)).opportunity,
  addOpportunityFile: async (id, kind, file, isPublic) => (await upload<{ file: { id: string; kind: string; is_public: boolean; url: string } }>(
    'POST', `/investments/opportunities/${id}/files`, formData({ kind, file, is_public: isPublic }),
  )).file,
  removeOpportunityFile: async (id, fileId) => { await del(`/investments/opportunities/${id}/files/${fileId}`); },
  publishOpportunity: async (id) => (await post<{ opportunity: InvestmentOpportunity }>(`/investments/opportunities/${id}/publish`)).opportunity,
  reviews: (params) => list('/investments/reviews', params),
  review: (id) => get(`/investments/reviews/${id}`),
  claimReview: (id) => post(`/investments/reviews/${id}/claim`),
  releaseReview: async (id) => (await post<{ task: InvestmentReview }>(`/investments/reviews/${id}/release`)).task,
  decideReview: async (id, input) => (await post<{ task: InvestmentReview }>(`/investments/reviews/${id}/decision`, input)).task,
  interests: (params) => list('/investments/interests', params),
  exportInterests: (opportunity_id, purpose) => file('/investments/interests/export', { opportunity_id, purpose }, 'investment-interests.csv'),
  revealInterestPhone: (id, purpose) => post(`/investments/interests/${id}/reveal-phone`, { purpose }),
  disclaimers: () => get('/investments/disclaimers'),
  publishDisclaimer: (body_ar, body_en) => post('/investments/disclaimers', { body_ar, body_en }),
};

const publishInside = async (): Promise<never> => { authorize('investments.publish_inside'); await delay(); return missing(); };
const reviewOnly = async (): Promise<never> => { authorize('investments.review'); await delay(); return missing(); };

export const investmentsMock: InvestmentsApi = {
  projects: (p) => emptyPage(p?.page, p?.per_page, 'investments.view'),
  project: async () => { authorize('investments.view'); await delay(); return missing(); },
  projectMedia: async () => { authorize('investments.view'); await delay(); return missing(); },
  createProject: publishInside,
  updateProject: publishInside,
  addProjectMedia: publishInside,
  removeProjectMedia: publishInside,
  setUnitAvailability: publishInside,
  publishProject: publishInside,
  addProgressUpdate: publishInside,
  opportunities: (p) => emptyPage(p?.page, p?.per_page, 'investments.view'),
  opportunity: async () => { authorize('investments.view'); await delay(); return missing(); },
  opportunityFile: async () => { authorize('investments.view'); await delay(); return missing(); },
  createOpportunity: publishInside,
  updateOpportunity: publishInside,
  addOpportunityFile: publishInside,
  removeOpportunityFile: publishInside,
  publishOpportunity: publishInside,
  reviews: (p) => emptyPage(p?.page, p?.per_page, 'investments.review'),
  review: reviewOnly,
  claimReview: reviewOnly,
  releaseReview: reviewOnly,
  decideReview: reviewOnly,
  interests: (p) => emptyPage(p?.page, p?.per_page, 'investment_interests.export'),
  exportInterests: async () => { authorize('investment_interests.export'); await delay(); return missing(); },
  revealInterestPhone: async () => { authorize('sensitive_data.reveal'); await delay(); return missing(); },
  disclaimers: async () => { authorize('investment_disclaimer.manage'); await delay(); return { current_version_id: null, items: [] }; },
  publishDisclaimer: async () => { authorize('investment_disclaimer.manage'); await delay(); return missing(); },
};
