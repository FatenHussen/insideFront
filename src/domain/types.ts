import type { ListingState, RequestState } from './stateMachines';

/* ---------- Transport shapes ---------- */

/** One page of a list, whatever pagination shape the API used (see http.ts → toPage). */
export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

/* ---------- Staff identity & access (docs/DASHBOARD_API.md §6–7) ---------- */

/** StaffProfile: GET /auth/me, and the `staff` of a successful MFA step. */
export interface StaffProfile {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  status: 'active' | 'suspended';
  mfa_enrolled: boolean;
  roles: string[];
  permissions: string[];
}

export interface DashboardSection {
  key: string;
  label: string;
  module: string;
  actions: Record<string, boolean>;
}

/** GET /dashboard/capabilities: what this staff member may see and do. */
export interface Capabilities {
  sections: DashboardSection[];
  permissions: string[];
  roles: string[];
}

/** POST /auth/login. The challenge token only opens the three MFA endpoints, for `expiresIn` seconds. */
export interface LoginChallenge {
  mfaRequired: boolean;
  enrollmentRequired: boolean;
  challengeToken: string;
  expiresIn: number;
}

/** POST /auth/mfa/enroll. */
export interface MfaEnrollment {
  secret: string;
  provisioningUri: string;
}

/** POST /auth/mfa/confirm or /auth/mfa/verify. `recoveryCodes` only after the first confirm. */
export interface AccessGrant {
  token: string;
  expiresAt: string | null;
  staff: StaffProfile;
  recoveryCodes?: string[];
}

export type MfaProof = { code: string } | { recovery_code: string };

/** A team member as the requests inbox shows it (assignees). */
export interface TeamMember {
  id: string;
  name: string;
  email: string;
}

/* ---------- Dashboard overview (GET /dashboard/overview) ---------- */

export const OVERVIEW_METRICS = [
  'staff_active', 'staff_suspended', 'roles_total',
  'customers_active', 'customers_suspended',
  'organizations_verified', 'organizations_suspended', 'organization_verifications_pending',
  'subscriptions_active', 'promotions_active',
] as const;
export type OverviewMetric = (typeof OVERVIEW_METRICS)[number];

/** A missing key means "no permission to read it", never zero. */
export type OverviewMetrics = Partial<Record<OverviewMetric, number>>;

/* ---------- Review queues (FR-ADM-01, GET /reviews…) ---------- */

export type ReviewQueue = 'new' | 'edited' | 'duplicate' | 'reported' | 'offices';
/** The queues served by review tasks (claim → decide). */
export type TaskQueue = 'new' | 'edited';
export type ReviewDecision = 'approve' | 'reject' | 'request_changes';

export interface ReviewTask {
  id: string;
  queue: TaskQueue;
  status: 'open' | 'decided' | 'cancelled';
  listing_id: string;
  revision_id: string;
  submitted_at: string;
  claimed_by: string | null;
  claim_expires_at: string | null;
  /** True when another reviewer holds a live claim, or the task is no longer open. */
  read_only: boolean;
  decision: ReviewDecision | null;
  reason_code: string | null;
  reason_note: string | null;
  decided_at: string | null;
  review_seconds: number | null;
}

export interface ListingRevisionView {
  id: string;
  revision_number: number;
  payload: Record<string, unknown>;
  images: { id: string; content_hash: string; display_order: number; original_url: string }[];
}

export interface ReviewTaskDetail {
  task: ReviewTask;
  listing: { id: string; reference: string; publisher_type: string; organization_id: string | null; owner_user_id: string | null };
  submitted: ListingRevisionView;
  approved: ListingRevisionView | null;
  /** Field → before/after against the approved revision; null for a new listing. */
  changes: Record<string, { before: unknown; after: unknown }> | null;
  duplicates: { id: string; similar_listing_id: string; score: number; signals: unknown }[];
  open_reports: number;
}

/** POST /reviews/{task}/claim. The token must accompany the decision. */
export interface ReviewClaim {
  task: ReviewTask;
  claim_token: string;
  claim_expires_at: string | null;
}

export interface ReviewDecisionInput {
  decision: ReviewDecision;
  claimToken: string;
  /** Required unless approving: a code from GET /reviews/rejection-reasons. */
  reasonCode?: string;
  note?: string;
}

export interface RejectionReason {
  id: string;
  code: string;
  label: { ar: string; en: string };
  is_active: boolean;
  display_order: number;
}

export interface ListingReport {
  id: string;
  listing_id: string;
  reason: string;
  description: string | null;
  status: 'open' | 'resolved';
  resolution: string | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface DuplicateCandidate {
  id: string;
  listing_id: string;
  similar_listing_id: string;
  score: number;
  signals: unknown;
  status: string;
  created_at: string;
}

/* ---------- Office verification (§11, GET /organizations/verifications…) ---------- */

export type VerificationStatus = 'pending' | 'approved' | 'rejected' | 'changes_requested';
export type VerificationDecisionValue = Exclude<VerificationStatus, 'pending'>;

export interface VerificationRequest {
  id: string;
  organization_id: string;
  submission_version: number;
  profile_version: number;
  status: VerificationStatus;
  document_versions: Record<string, number>;
  submitted_at: string;
  decided_at: string | null;
}

export interface OfficeVerificationItem extends VerificationRequest {
  organization: { id: string; commercial_name: string };
}

export interface StaffOrganization {
  id: string;
  slug: string;
  owner_user_id: string;
  commercial_name: string;
  address: string | null;
  contact_numbers: string[];
  description: string | null;
  has_logo: boolean;
  verification_status: string;
  account_status: string;
  profile_version: number;
  verified_at: string | null;
  created_at: string;
}

export interface OrganizationDocument {
  id: string;
  document_type: string;
  original_name: string;
  mime_type: string;
  size_bytes: number;
  version: number;
  is_current: boolean;
  uploaded_at: string;
}

export interface VerificationDecision {
  decision: VerificationDecisionValue;
  reason: string | null;
  reviewer_id: string;
  decided_at: string;
}

export interface OfficeVerificationDetail {
  verification: VerificationRequest & { decision: VerificationDecision | null };
  organization: StaffOrganization;
  documents: OrganizationDocument[];
}

/* ---------- Listings (used by the requests inbox) ---------- */

export type PublisherType = 'owner' | 'office';

export interface ListingSummary {
  id: number;
  reference: string;
  title: string;
  purpose: 'sale' | 'rent';
  propertyType: string;
  neighborhood: string;
  priceUsd: number;
  areaM2: number;
  photos: number;
  publisherType: PublisherType;
  publisherName: string;
  state: ListingState;
}

/* ---------- Property requests (FR-ADM-02, UC-37/38) ---------- */

export interface PropertyRequest {
  id: number;
  reference: string;
  seekerName: string;
  seekerPhoneMasked: string;
  purpose: 'sale' | 'rent';
  propertyType: string;
  neighborhoods: string[];
  budgetMinUsd: number;
  budgetMaxUsd: number;
  rooms?: number;
  notes?: string;
  state: RequestState;
  assignee?: { id: string; name: string } | null;
  createdAt: string;
  acceptedAt?: string;
  firstOfferAt?: string;
  offersCount: number;
  matchesCount: number;
  timeline: TimelineEntry[];
}

export interface TimelineEntry {
  at: string;
  actor: string;
  kind: 'state' | 'offer' | 'reply' | 'note';
  text: string;
}

export interface Match { listing: ListingSummary; score: number }

/* ---------- Audit (FR-ADM-12) ---------- */

export interface AuditEntry {
  id: number;
  at: string;
  actor: string;
  kind: 'action' | 'access';
  action: string;
  subject: string;
  before?: string;
  after?: string;
}
