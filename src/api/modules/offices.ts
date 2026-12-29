/** Organizations administration and capability verification, D3 gate (§11, §28). */
import type { OrganizationDocument, Paginated, StaffOrganization, VerificationDecisionValue } from '@/domain/types';
import { blob, get, items, list, patch, post } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export interface OrganizationDetail {
  organization: StaffOrganization;
  capabilities: { type: string; status: string }[];
  documents: OrganizationDocument[];
  verifications: unknown[];
}

export interface CapabilityRequest {
  id: string;
  organization_id: string;
  capability_type: 'property_developer' | 'investment_company';
  submission_version: number;
  status: string;
  submitted_at: string;
  decided_at: string | null;
  decision_reason: string | null;
  organization?: { id: string; commercial_name: string };
}

/** The office documents (§11.9) use `office`; developer and investment-company capabilities (§28.5) use their own type. */
export type RequirementType = 'office' | 'property_developer' | 'investment_company';
export type CapabilityRequirementType = Exclude<RequirementType, 'office'>;

export interface DocumentRequirement {
  id: string;
  organization_type: RequirementType;
  code: string;
  name: { ar: string; en: string };
  is_required: boolean;
  is_active: boolean;
  display_order: number;
}

/** Create body (§11.9, §28.6). `code` is fixed after creation; the type comes from the route or `organization_type`. */
export interface RequirementInput {
  code: string;
  name_ar: string;
  name_en: string;
  is_required?: boolean;
  /** 0–100000; omitted = after the last item of the type. */
  display_order?: number;
}

/** Update body (§11.9, §28.7). `code` and `organization_type` are refused (422). */
export interface RequirementUpdate {
  name_ar?: string;
  name_en?: string;
  is_required?: boolean;
  is_active?: boolean;
  display_order?: number;
}

/** A verified office's pending name or registration-number change (§11.10). */
export interface ProfileChange {
  id: string;
  organization: { id: string; commercial_name: string; commercial_registration_number: string | null };
  /** Only the fields to change. */
  changes: { commercial_name?: string; commercial_registration_number?: string | null };
  status: 'pending' | 'approved' | 'rejected' | 'superseded';
  requested_at: string;
  decided_at: string | null;
  decision_reason: string | null;
}

export interface OfficesApi {
  list(params?: { search?: string; verification_status?: string; account_status?: string; page?: number; per_page?: number }): Promise<Paginated<StaffOrganization>>;
  get(id: string): Promise<OrganizationDetail>;
  suspend(id: string, reason: string): Promise<StaffOrganization>;
  reactivate(id: string, reason: string): Promise<StaffOrganization>;
  document(id: string): Promise<Blob>;
  capabilityRequests(params?: { status?: string; type?: string; page?: number; per_page?: number }): Promise<Paginated<CapabilityRequest>>;
  capabilityRequest(id: string): Promise<{ request: CapabilityRequest; organization: StaffOrganization; capabilities: { type: string; status: string }[]; documents: unknown[] }>;
  decideCapability(id: string, decision: VerificationDecisionValue, reason?: string): Promise<CapabilityRequest>;
  capabilityDocument(id: string): Promise<Blob>;
  /** §28.5 (D3 gate): developer and investment-company requirements, inactive ones included. */
  requirements(organization_type?: CapabilityRequirementType): Promise<DocumentRequirement[]>;
  createRequirement(input: RequirementInput & { organization_type: CapabilityRequirementType }): Promise<DocumentRequirement>;
  updateRequirement(id: string, input: RequirementUpdate): Promise<DocumentRequirement>;
  /** §11.9: the office verification documents the app asks for (not gated). */
  officeRequirements(): Promise<DocumentRequirement[]>;
  createOfficeRequirement(input: RequirementInput): Promise<DocumentRequirement>;
  updateOfficeRequirement(id: string, input: RequirementUpdate): Promise<DocumentRequirement>;
  /** §11.10: oldest first; `status` defaults to pending on the server. */
  profileChanges(params?: { status?: ProfileChange['status']; organization_id?: string; page?: number }): Promise<Paginated<ProfileChange>>;
  decideProfileChange(organizationId: string, changeId: string, decision: 'approved' | 'rejected', reason?: string): Promise<ProfileChange>;
}

const orgOf = async (p: Promise<{ organization: StaffOrganization }>) => (await p).organization;
const requirementOf = async (p: Promise<{ requirement: DocumentRequirement }>) => (await p).requirement;
const missing = (): never => fail(404, 'NOT_FOUND');

export const officesHttp: OfficesApi = {
  list: (params) => list('/organizations', params),
  get: (id) => get(`/organizations/${id}`),
  suspend: (id, reason) => orgOf(post(`/organizations/${id}/suspend`, { reason })),
  reactivate: (id, reason) => orgOf(post(`/organizations/${id}/reactivate`, { reason })),
  document: (id) => blob(`/organizations/documents/${id}`),
  capabilityRequests: (params) => list('/organizations/capability-requests', params),
  capabilityRequest: (id) => get(`/organizations/capability-requests/${id}`),
  decideCapability: async (id, decision, reason) => (await post<{ request: CapabilityRequest }>(`/organizations/capability-requests/${id}/decision`, { decision, ...(reason ? { reason } : {}) })).request,
  capabilityDocument: (id) => blob(`/organizations/capability-documents/${id}`),
  requirements: (organization_type) => items('/organizations/document-requirements', { organization_type }),
  createRequirement: (input) => requirementOf(post('/organizations/document-requirements', input)),
  updateRequirement: (id, input) => requirementOf(patch(`/organizations/document-requirements/${id}`, input)),
  officeRequirements: () => items('/organizations/office-document-requirements'),
  createOfficeRequirement: (input) => requirementOf(post('/organizations/office-document-requirements', input)),
  updateOfficeRequirement: (id, input) => requirementOf(patch(`/organizations/office-document-requirements/${id}`, input)),
  profileChanges: (params) => list('/organizations/profile-changes', params),
  decideProfileChange: async (organizationId, changeId, decision, reason) =>
    (await post<{ change: ProfileChange }>(`/organizations/${organizationId}/profile-changes/${changeId}/decision`, { decision, ...(reason ? { reason } : {}) })).change,
};

export const officesMock: OfficesApi = {
  list: (p) => emptyPage(p?.page, p?.per_page, 'organizations.view'),
  get: async () => { authorize('organizations.view'); await delay(); return missing(); },
  suspend: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  reactivate: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  document: async () => { authorize('organizations.documents.view'); await delay(); return missing(); },
  capabilityRequests: (p) => emptyPage(p?.page, p?.per_page, 'organizations.capabilities.review'),
  capabilityRequest: async () => { authorize('organizations.capabilities.review'); await delay(); return missing(); },
  decideCapability: async () => { authorize('organizations.capabilities.review'); await delay(); return missing(); },
  capabilityDocument: async () => { authorize('organizations.capabilities.review'); await delay(); return missing(); },
  requirements: async () => { authorize('organizations.capabilities.review', 'organizations.manage'); await delay(); return []; },
  createRequirement: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  updateRequirement: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  officeRequirements: async () => { authorize('organizations.review', 'organizations.manage'); await delay(); return []; },
  createOfficeRequirement: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  updateOfficeRequirement: async () => { authorize('organizations.manage'); await delay(); return missing(); },
  profileChanges: (p) => emptyPage(p?.page, 20, 'organizations.review'),
  decideProfileChange: async () => { authorize('organizations.review'); await delay(); return missing(); },
};
