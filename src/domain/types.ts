import type { RequestStatus } from './stateMachines';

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
  status: 'active' | 'suspended' | 'invited';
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

/** Staff object of GET /staff (§8): roles as objects, unlike StaffProfile. */
export interface StaffMember {
  id: string;
  username: string;
  full_name: string;
  email: string | null;
  status: 'active' | 'suspended' | 'invited';
  mfa_enabled: boolean;
  last_login_at: string | null;
  created_at: string;
  roles: { id: string; name: string }[];
  permissions: string[];
  invitation?: {
    status: 'pending' | 'accepted' | 'expired' | 'revoked';
    sent_at: string | null;
    expires_at: string;
  } | null;
}

/* ---------- Catalog (public, GET /api/v1/public/catalog/{resource}) ---------- */

export type PublicCatalogResource = 'regions' | 'neighborhoods' | 'property-types' | 'property-purposes';

/** A catalog record; the public list returns active records only, up to 500. */
export interface CatalogItem {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  parent_id?: string | null;
  region_id?: string | null;
}

/** A catalog name embedded in another object (CatalogLabels on the server). */
export interface CatalogLabel {
  id: string;
  code?: string;
  name_ar: string;
  name_en: string;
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

/* ---------- Period metrics (GET /metrics, FR-ADM-10) ---------- */

export interface MetricsPeriod { from: string; to: string }
export interface MetricsTarget { target: number; achieved: number }
/** Amounts stay per currency; the API never converts or sums across currencies. */
export type MoneyByCurrency = Record<string, string>;

export interface PeriodMetrics {
  genuine_requests: number;
  requests_submitted: number;
  listings_published: number;
  office_contact_clicks: number;
  inquiries: number;
  deals: number;
  commissions_collected: MoneyByCurrency;
  offices_verified: number;
  trials_started: number;
  subscriptions_activated: number;
  trial_conversions: number;
  average_review_seconds: number | null;
  /** Office verification, from submission to decision. */
  average_office_review_seconds?: number | null;
  average_first_offer_seconds: number | null;
  service_requests: number;
  payments_succeeded?: number;
  payments_collected?: MoneyByCurrency;
  payments_by_purpose?: Record<string, number>;
  investment_projects_published?: number;
  investment_opportunities_published?: number;
  investment_interests?: number;
}

export interface MetricsReport {
  period: MetricsPeriod;
  previous_period: MetricsPeriod | null;
  launch_at: string | null;
  targets: { genuine_requests: MetricsTarget; subscribed_offices: MetricsTarget };
  metrics: PeriodMetrics;
  previous_metrics: PeriodMetrics | null;
}

export type MetricsInterval = 'day' | 'week';

/** One bucket of GET /metrics/series. Count keys match PeriodMetrics; empty buckets are zero, empty averages are null. */
export interface MetricsSeriesPoint {
  start: string;
  end: string;
  metrics: PeriodMetrics;
}

export interface MetricsSeries {
  period: MetricsPeriod;
  previous_period: MetricsPeriod | null;
  launch_at: string | null;
  interval: MetricsInterval;
  points: MetricsSeriesPoint[];
  previous_points: MetricsSeriesPoint[] | null;
}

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

/**
 * A region embedded in another object. `governorate` is the region's direct parent,
 * not necessarily a record of kind "governorate".
 */
export interface RegionSummary {
  id: string;
  name_ar: string;
  name_en: string;
  governorate: { id: string; name_ar: string; name_en: string } | null;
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
  /**
   * Staff image routes (§11.8), null when nothing was uploaded. They work for an office in any
   * state, but need the bearer token, so load them through api.organizations.image().
   */
  logo_url: string | null;
  has_cover: boolean;
  cover_url: string | null;
  region: RegionSummary | null;
  /** International format, e.g. +9639…. */
  whatsapp_number: string | null;
  /**
   * False: the office cannot request verification or start the free trial yet.
   * The number itself stays encrypted and is never returned.
   */
  has_commercial_registration_number: boolean;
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

/* ---------- Property requests (FR-ADM-02, UC-37/38, §22) ---------- */

export type RequestRejectionCode = 'not_serious' | 'incomplete_data' | 'out_of_coverage' | 'duplicate' | 'unrealistic_budget' | 'other';
/** Reasons staff may close with; `merged` and `account_deleted` are set by the system only. */
export type StaffClosureReason = 'found_via_inside' | 'found_elsewhere' | 'no_longer_searching';
export type ClosureReason = StaffClosureReason | 'merged' | 'account_deleted';

export interface AdminRequest {
  id: string;
  reference: string;
  status: RequestStatus;
  /** `display_name` is null when the seeker skipped the name step. */
  seeker: { id: string; display_name: string | null; phone_masked: string | null };
  /** Catalog ids only; names come from the public catalog (see useCatalogNames). */
  criteria: {
    purpose_id: string | null;
    property_type_id: string | null;
    region_id: string | null;
    neighborhood_id: string | null;
    /** Amounts are decimal strings, e.g. "50000.0000". */
    budget: { min: string | null; max: string | null; currency: string };
    rooms: number | null;
    area_sqm: number | null;
    floor: number | null;
    finishing: string | null;
    furnishing: string | null;
    legal_status: string | null;
    description: string | null;
    rent_duration_months: number | null;
  };
  /** Only when status = rejected. */
  rejection: { reason_code: RequestRejectionCode; note: string | null; rejected_by: string | null; rejected_at: string | null } | null;
  /** Only when status = closed. */
  closure: {
    reason: ClosureReason;
    note: string | null;
    closed_by: 'seeker' | 'staff' | 'system';
    closed_at: string | null;
    merged_into_id: string | null;
    merged_into_reference: string | null;
  } | null;
  assigned_staff: { id: string; full_name: string | null; assigned_at: string | null } | null;
  accepted_at: string | null;
  first_offer_at: string | null;
  first_offer_latency_seconds: number | null;
  last_activity_at: string;
  continuation_asked_at: string | null;
  /** The seeker did not answer "still searching?" within 7 days. Never closes the request by itself. */
  no_response: boolean;
  no_response_flagged_at: string | null;
  /** Present on the list; absent after an action. */
  offers_count?: number;
  created_at: string;
  updated_at: string;
}

/** A published listing as matches and offers embed it (MatchedListingResource). */
export interface MatchedListing {
  id: string;
  reference: string;
  title: string;
  title_en: string | null;
  price: { amount: string; currency: string; period: 'monthly' | null };
  property_type: CatalogLabel | null;
  purpose: CatalogLabel | null;
  region: CatalogLabel | null;
  neighborhood: CatalogLabel | null;
  attributes: { rooms: number | null; bathrooms: number | null; floor: number | null; furnishing: string | null; area_sqm: number | null };
  published_at: string | null;
  cover_image_url?: string | null;
}

export interface RequestMatch {
  id: string;
  matched_at: string;
  listing: MatchedListing | null;
  /** 0–100. */
  score: number;
  /** Already sent to this request: the listing cannot be picked again. */
  already_offered: boolean;
}

export type OfferResponse = 'want_viewing' | 'not_suitable';
/** Why the seeker found an offer unsuitable; the server sends no labels (DASHBOARD_DESIGN_ALIGNMENT.md §7). */
export type OfferDeclineReason = 'price' | 'location' | 'size' | 'condition' | 'other';

export interface RequestOffer {
  id: string;
  batch_id: string;
  /** Shown to the seeker. */
  note: string | null;
  sent_at: string;
  /** False once the listing is no longer public; `listing` is then null. */
  is_available: boolean;
  response: OfferResponse | null;
  /** Only with response = not_suitable. */
  response_reason_code: OfferDeclineReason | null;
  response_reason: string | null;
  responded_at: string | null;
  /** First word of the sender's full name, as the seeker sees it; null if unavailable. */
  sender: { first_name: string } | null;
  listing: MatchedListing | null;
  listing_id: string;
  sent_by: string | null;
}

export interface RequestEvent {
  id: string;
  event_type: string;
  actor_type: 'seeker' | 'staff' | 'system';
  actor_id: string | null;
  from_status: RequestStatus | null;
  to_status: RequestStatus | null;
  /** Full payload for staff, including internal note bodies. */
  payload: Record<string, unknown>;
  occurred_at: string;
  visible_to_seeker: boolean;
}

/** GET /requests/{id}. */
export interface RequestDetail {
  request: AdminRequest;
  /** The seeker's other requests within your scope, newest first (up to 20). */
  other_requests: { id: string; reference: string; status: RequestStatus; merged_into_id: string | null; created_at: string }[];
  /** Requests merged into this one. */
  merged_requests: { id: string; reference: string; merged_at: string | null }[];
  offers: RequestOffer[];
  /** Oldest first. */
  timeline: RequestEvent[];
}

/* ---------- Audit (FR-ADM-12, §19) ---------- */

export interface AuditFilters {
  event_type?: string;
  actor_id?: string;
  target_type?: string;
  target_id?: string;
  /** YYYY-MM-DD; `to` includes the whole day. */
  from?: string;
  to?: string;
}

export interface AuditLogEntry {
  id: string;
  event_type: string;
  /** A PHP class name ending in StaffUser or User; null when nobody was signed in. */
  actor_type: string | null;
  actor_id: string | null;
  target_type: string | null;
  target_id: string | null;
  request_id: string | null;
  occurred_at: string;
  /** Always objects (possibly empty), scrubbed of secrets. */
  metadata: Record<string, unknown>;
  before_values: Record<string, unknown>;
  after_values: Record<string, unknown>;
}

export interface SensitiveAccessEntry {
  id: string;
  actor_type: string | null;
  actor_id: string | null;
  target_type: string;
  target_id: string | null;
  /** e.g. "phone", "file". */
  field: string;
  purpose: string | null;
  request_id: string | null;
  occurred_at: string;
}
