import type { Role } from './rbac';
import type { ListingState, RequestState } from './stateMachines';

/* ---------- Transport shapes (mirror Laravel API Resources) ---------- */

export interface Paginated<T> {
  data: T[];
  meta: { current_page: number; last_page: number; per_page: number; total: number };
}

export interface ValidationErrorBody {
  message: string;
  errors: Record<string, string[]>;
}

/* ---------- Identity ---------- */

export interface TeamMember {
  id: number;
  name: string;
  email: string;
  role: Role;
}

export interface Session {
  token: string;
  user: TeamMember;
}

/* ---------- KPIs (FR-ADM-10) ---------- */

export type Period = '7d' | '30d' | '90d' | 'since_launch';

export interface KpiValue { current: number; previous: number }

export interface KpiSummary {
  period: Period;
  goals: { realRequests: { value: number; target: 1000 }; paidOffices: { value: number; target: 50 } };
  publishedListings: KpiValue;
  inquiries: KpiValue;
  deals: KpiValue;
  commissionsDueUsd: KpiValue;
  commissionsCollectedUsd: KpiValue;
  medianReviewMinutes: KpiValue;
  medianFirstOfferHours: KpiValue;
  trialConversionRate: KpiValue;
  realRequestsSeries: { date: string; count: number }[];
}

/* ---------- Review queues (FR-ADM-01, UC-35) ---------- */

export type ReviewQueue = 'new' | 'edited' | 'duplicate' | 'reported' | 'offices';
export type ReviewDecision = 'approve' | 'reject' | 'request_changes';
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

export interface ReviewItem {
  id: number;
  queue: ReviewQueue;
  submittedAt: string;
  listing: ListingSummary;
  /** Fields that changed vs. the approved version (FR-ADM-01 م.ق-2). */
  diff?: { field: string; before: string; after: string }[];
  /** For duplicates: the listing it probably duplicates. */
  duplicateOf?: { reference: string; similarity: number };
  reportReason?: string;
  lockedBy?: { id: number; name: string } | null;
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
  assignee?: { id: number; name: string } | null;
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
