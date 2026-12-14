/**
 * The single contract between the UI and the backend.
 * Both the HTTP client (Laravel) and the in-browser mock implement it,
 * so screens never know which one they are talking to.
 */
import type {
  AuditEntry, KpiSummary, Match, Paginated, Period, PropertyRequest,
  ReviewDecision, ReviewItem, ReviewQueue, Session, TeamMember,
} from '@/domain/types';
import type { RequestAction } from '@/domain/stateMachines';

export interface LoginChallenge { challengeId: string }

export interface ApiClient {
  auth: {
    /** Step 1: credentials → 2FA challenge (NFR-SEC-05). */
    login(email: string, password: string): Promise<LoginChallenge>;
    /** Step 2: one-time code → session. */
    verify(challengeId: string, code: string): Promise<Session>;
    me(): Promise<TeamMember>;
    logout(): Promise<void>;
  };
  kpis: { summary(period: Period): Promise<KpiSummary> };
  review: {
    counts(): Promise<Record<ReviewQueue, number>>;
    list(queue: ReviewQueue, page?: number): Promise<Paginated<ReviewItem>>;
    /** Locks the item for the current reviewer (FR-ADM-01 م.ق-4). 409 if held by someone else. */
    lock(id: number): Promise<ReviewItem>;
    release(id: number): Promise<void>;
    decide(id: number, decision: ReviewDecision, reason?: string): Promise<void>;
  };
  requests: {
    list(params: { scope: 'inbox' | 'active' | 'closed' | 'mine'; page?: number }): Promise<Paginated<PropertyRequest>>;
    get(id: number): Promise<PropertyRequest>;
    matches(id: number): Promise<Match[]>;
    act(id: number, action: RequestAction, payload?: { reason?: string; assigneeId?: number; listingIds?: number[]; note?: string; mergeIntoId?: number }): Promise<PropertyRequest>;
    assignees(): Promise<TeamMember[]>;
  };
  pii: {
    /** Reveals a masked phone number and writes an access-log entry (BR-34, SD-12). */
    revealPhone(subject: { type: 'request' | 'listing_owner'; id: number }): Promise<{ phone: string }>;
  };
  audit: { list(params: { kind: 'action' | 'access'; page?: number }): Promise<Paginated<AuditEntry>> };
}
