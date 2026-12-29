/**
 * The single contract between the UI and the backend.
 * Both the HTTP client (Laravel, /api/v1/admin) and the in-browser mock implement it,
 * so screens never know which one they are talking to.
 */
import type {
  AccessGrant, AdminRequest, AuditFilters, AuditLogEntry, Capabilities, CatalogItem, DuplicateCandidate, ListingReport,
  LoginChallenge, MfaEnrollment, MfaProof, OfficeVerificationDetail, OfficeVerificationItem, OverviewMetrics, Paginated,
  PublicCatalogResource, RejectionReason, RequestDetail, RequestEvent, RequestMatch, RequestOffer, RequestRejectionCode,
  ReviewClaim, ReviewDecisionInput, ReviewQueue, ReviewTask, ReviewTaskDetail, SensitiveAccessEntry, StaffClosureReason,
  StaffMember, StaffProfile, TaskQueue, VerificationDecisionValue,
} from '@/domain/types';
import type { RequestStatus } from '@/domain/stateMachines';
import type { DownloadedFile } from './transport';

/** GET /requests filters (§22.1). Without requests.view_all the API only returns requests assigned to you. */
export interface RequestListParams {
  status?: RequestStatus;
  assignedStaffId?: string;
  unassigned?: boolean;
  /** Exact reference, e.g. REQ-261205-7KQ2XM. */
  reference?: string;
  /** true: only requests flagged "no reply"; false: only unflagged ones. */
  noResponse?: boolean;
  page?: number;
}

export interface ApiClient {
  auth: {
    /** Step 1: login (username or email) + password → challenge token (ability "mfa:pending", 5 min). */
    login(login: string, password: string): Promise<LoginChallenge>;
    /** First sign-in only: a new TOTP secret to show as a QR code. */
    enroll(challengeToken: string): Promise<MfaEnrollment>;
    /** First sign-in only: the first authenticator code → access token + one-time recovery codes. */
    confirm(challengeToken: string, code: string): Promise<AccessGrant>;
    /** Every other sign-in: authenticator code or a recovery code → access token. */
    verify(challengeToken: string, proof: MfaProof): Promise<AccessGrant>;
    me(): Promise<StaffProfile>;
    /** Deletes the current access token on the server. */
    logout(): Promise<void>;
  };
  dashboard: {
    capabilities(): Promise<Capabilities>;
    overview(): Promise<OverviewMetrics>;
  };
  review: {
    /** Open items per queue. */
    /** Open items per queue; a queue the staff member may not open is absent. */
    summary(): Promise<Partial<Record<ReviewQueue, number>>>;
    tasks(queue: TaskQueue, page?: number): Promise<Paginated<ReviewTask>>;
    task(id: string): Promise<ReviewTaskDetail>;
    /** Locks the item for the current reviewer (FR-ADM-01 م.ق-4). 409 REVIEW_TASK_LOCKED if someone else holds it. */
    claim(id: string): Promise<ReviewClaim>;
    release(id: string): Promise<void>;
    decide(id: string, input: ReviewDecisionInput): Promise<ReviewTask>;
    rejectionReasons(): Promise<RejectionReason[]>;
    reports(page?: number): Promise<Paginated<ListingReport>>;
    duplicates(page?: number): Promise<Paginated<DuplicateCandidate>>;
  };
  organizations: {
    verifications(page?: number): Promise<Paginated<OfficeVerificationItem>>;
    verification(id: string): Promise<OfficeVerificationDetail>;
    decide(id: string, decision: VerificationDecisionValue, reason?: string): Promise<void>;
    /** An office's `logo_url` or `cover_url` (§11.8). The route needs the bearer token, so the image comes back as a Blob. */
    image(url: string): Promise<Blob>;
  };
  /** Property requests inbox (§22). Every call is also bound by the record scope: out of scope is a 404. */
  requests: {
    list(params: RequestListParams): Promise<Paginated<AdminRequest>>;
    get(id: string): Promise<RequestDetail>;
    /** Suggested published listings, best score first (25 a page). */
    matches(id: string, page?: number): Promise<Paginated<RequestMatch>>;
    /** pending_review → searching. Without requests.view_all the request is also assigned to you. */
    accept(id: string): Promise<AdminRequest>;
    /** pending_review → rejected. `note` is required when the code is `other`; the seeker sees both. */
    reject(id: string, input: { reasonCode: RequestRejectionCode; note?: string }): Promise<AdminRequest>;
    /** Closes `id` (a pending duplicate) into `targetId`, an open request of the same seeker. */
    merge(id: string, targetId: string): Promise<{ request: AdminRequest; mergedRequest: AdminRequest }>;
    /** Assign or reassign to an active staff member who holds requests.view or requests.view_all. */
    assign(id: string, staffId: string): Promise<AdminRequest>;
    /** 1–20 listings; re-sending one already offered is a no-op. The note is shown to the seeker. */
    sendOffers(id: string, input: { listingIds: string[]; note?: string }): Promise<{ offers: RequestOffer[]; request: AdminRequest }>;
    close(id: string, input: { reason: StaffClosureReason; note?: string }): Promise<AdminRequest>;
    /** Internal note, never shown to the seeker; allowed in any status. */
    addNote(id: string, body: string): Promise<RequestEvent>;
    /** Reveals the seeker's phone and writes a sensitive-access log entry with `purpose` (BR-34, SD-12). */
    revealSeekerPhone(id: string, purpose: string): Promise<{ phone: string }>;
  };
  staff: {
    /** GET /staff (§8.1), needs staff.view. */
    list(params?: { status?: 'active' | 'suspended' | 'invited'; search?: string; page?: number; perPage?: number }): Promise<Paginated<StaffMember>>;
  };
  catalog: {
    /** Public catalog (no token): active records only, up to 500. Neighborhoods can be narrowed to a region. */
    list(resource: PublicCatalogResource, params?: { regionId?: string }): Promise<CatalogItem[]>;
  };
  /** Read-only logs (§19), both need audit.view. */
  audit: {
    actions(params: AuditFilters & { page?: number }): Promise<Paginated<AuditLogEntry>>;
    access(params: Omit<AuditFilters, 'event_type'> & { field?: string; page?: number }): Promise<Paginated<SensitiveAccessEntry>>;
    exportActions(params?: AuditFilters): Promise<DownloadedFile>;
    exportAccess(params?: Omit<AuditFilters, 'event_type'> & { field?: string }): Promise<DownloadedFile>;
  };
}
