/**
 * The single contract between the UI and the backend.
 * Both the HTTP client (Laravel, /api/v1/admin) and the in-browser mock implement it,
 * so screens never know which one they are talking to.
 */
import type {
  AccessGrant, AuditEntry, Capabilities, DuplicateCandidate, ListingReport, LoginChallenge, Match,
  MfaEnrollment, MfaProof, OfficeVerificationDetail, OfficeVerificationItem, OverviewMetrics, Paginated,
  PropertyRequest, RejectionReason, ReviewClaim, ReviewDecisionInput, ReviewQueue, ReviewTask,
  ReviewTaskDetail, StaffProfile, TaskQueue, TeamMember, VerificationDecisionValue,
} from '@/domain/types';
import type { RequestAction } from '@/domain/stateMachines';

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
  };
  requests: {
    list(params: { scope: 'inbox' | 'active' | 'closed' | 'mine'; page?: number }): Promise<Paginated<PropertyRequest>>;
    get(id: number): Promise<PropertyRequest>;
    matches(id: number): Promise<Match[]>;
    act(id: number, action: RequestAction, payload?: { reason?: string; assigneeId?: string; listingIds?: number[]; note?: string; mergeIntoId?: number }): Promise<PropertyRequest>;
    assignees(): Promise<TeamMember[]>;
  };
  pii: {
    /** Reveals a masked phone number and writes an access-log entry (BR-34, SD-12). */
    revealPhone(subject: { type: 'request' | 'listing_owner'; id: number }): Promise<{ phone: string }>;
  };
  audit: { list(params: { kind: 'action' | 'access'; page?: number }): Promise<Paginated<AuditEntry>> };
}
