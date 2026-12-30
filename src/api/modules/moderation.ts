/** Listings administration and the review extras (§20, §21, plus the office-verification claim of §11.4.1). */
import type { OfficeVerificationDetail, Paginated, RejectionReason, VerificationDecisionValue, VerificationRequest } from '@/domain/types';
import { blob, get, items, list, patch, post, put } from '../transport';
import { authorize, currentStaff, delay, fail, find, hoursAgo, invalid, now, paginate, placeholderImage, uuid } from '../mock/kit';
import { REJECTION_REASONS, seedListings } from '../mock/seed';
import { mockClient } from '../mock/mockClient';

export type HiddenReason = 'availability' | 'subscription' | 'account' | 'office_suspended' | 'over_limit' | 'moderation';

export interface ListingRevision {
  id: string;
  revision_number: number;
  status: string;
  submitted_at: string | null;
  decided_at: string | null;
  decision_reason_code: string | null;
  decision_note: string | null;
  payload: Record<string, unknown>;
  images: { id: string; display_order: number; content_hash: string; original_url: string }[];
}

export interface StaffListing {
  id: string;
  reference: string;
  publisher_type: 'owner' | 'office';
  owner_user_id: string | null;
  organization_id: string | null;
  /** Set when the team entered the listing (§21.10); only those accept the staff wizard. Absent on older servers. */
  created_by_staff_id?: string | null;
  status: string;
  is_public: boolean;
  hidden_reasons: string[];
  archived_at: string | null;
  archive_reason: string | null;
  title: string | null;
  /** Both parts are null until a first version is approved. */
  price: { amount: string | null; currency: string | null } | null;
  property_type_id: string | null;
  purpose_id: string | null;
  region_id: string | null;
  neighborhood_id: string | null;
  pending_revision_id: string | null;
  featured_until: string | null;
  published_at: string | null;
  availability_due_at: string | null;
  updated_at: string;
  revisions?: ListingRevision[];
}

export interface ListingSettings {
  availability_interval_days: number;
  availability_response_days: number;
  featured_duration_days: number;
}

export type ContactOutcome = 'available' | 'sold' | 'rented' | 'no_answer';

export interface ContactTask {
  id: string;
  status: 'open' | 'done';
  listing: { id: string; reference: string; owner_user_id: string };
  assigned_staff_id: string | null;
  outcome?: ContactOutcome | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface ListingListParams {
  status?: string;
  publisher_type?: string;
  owner_user_id?: string;
  organization_id?: string;
  visibility?: string;
  reference?: string;
  search?: string;
  /** true = entered by the team, false = published by customers from the app. */
  created_by_staff?: boolean;
  page?: number;
  per_page?: number;
}

/** Claim state shared by duplicate candidates, reports and verification requests (FR-ADM-01 م.ق-4). */
export interface ClaimState {
  claimed_by: string | null;
  claim_expires_at: string | null;
  /** Someone else holds it, or it is no longer open. */
  read_only: boolean;
  review_seconds: number | null;
}

export type DuplicateStatus = 'open' | 'confirmed' | 'dismissed';

/** §20.7 duplicate candidate. `score` is a 4-decimal string ("0.8500"); `signals` image/area/price are 0|1, description 0–1. */
export interface StaffDuplicate extends ClaimState {
  id: string;
  listing_id: string;
  similar_listing_id: string;
  score: string | number;
  signals: Record<string, number> | unknown;
  status: DuplicateStatus;
  created_at: string;
  decided_at: string | null;
}

export type ReportStatus = 'open' | 'resolved';
export type ReportAction = 'dismissed' | 'listing_hidden';

/** §20.9 listing report. The reporter is never shown. */
export interface StaffReport extends ClaimState {
  id: string;
  listing_id: string;
  reason: string;
  description: string | null;
  status: ReportStatus;
  resolution: ReportAction | null;
  resolution_note: string | null;
  created_at: string;
  resolved_at: string | null;
}

export interface RejectionReasonInput {
  code: string;
  label_ar: string;
  label_en: string;
  display_order?: number;
}

export type RejectionReasonPatch = Partial<Omit<RejectionReasonInput, 'code'>> & { is_active?: boolean };

export type VerificationWithClaim = VerificationRequest & Partial<ClaimState>;

export interface VerificationDecisionInput {
  decision: VerificationDecisionValue;
  /** Required unless approved; 3–2000. */
  reason?: string;
  /** Required on approval when the office has none yet (§11.6); ignored otherwise. */
  commercial_registration_number?: string;
}

export interface ModerationApi {
  listings(params?: ListingListParams): Promise<Paginated<StaffListing>>;
  listing(id: string): Promise<StaffListing>;
  settings(): Promise<ListingSettings>;
  updateSettings(input: Partial<ListingSettings>): Promise<ListingSettings>;
  originalImage(listingId: string, imageId: string): Promise<Blob>;
  hide(id: string, reason: string): Promise<StaffListing>;
  unhide(id: string, reason: string): Promise<StaffListing>;
  transfer(input: { organization_id: string; listing_ids: string[]; reason: string }): Promise<{ transferred: string[] }>;
  contactTasks(params?: { status?: 'open' | 'done'; page?: number; per_page?: number }): Promise<Paginated<ContactTask>>;
  resolveContactTask(id: string, note: string, outcome?: ContactOutcome | null): Promise<{ id: string; status: 'done'; outcome?: ContactOutcome | null }>;

  /** §20.7: highest score first. */
  duplicates(params?: { status?: DuplicateStatus; page?: number; per_page?: number }): Promise<Paginated<StaffDuplicate>>;
  /** §20.7.1: 15-minute hold, needs listings.reject. 409 REVIEW_TASK_LOCKED / DUPLICATE_ALREADY_DECIDED. */
  claimDuplicate(id: string): Promise<StaffDuplicate>;
  releaseDuplicate(id: string): Promise<StaffDuplicate>;
  /** §20.8: `confirmed` hides `listing_id` for moderation. */
  decideDuplicate(id: string, decision: 'confirmed' | 'dismissed'): Promise<{ id: string; status: DuplicateStatus }>;

  /** §20.9: oldest first. */
  reports(params?: { status?: ReportStatus; listing_id?: string; page?: number; per_page?: number }): Promise<Paginated<StaffReport>>;
  /** §20.9.1: holds every open report on the same listing. */
  claimReport(id: string): Promise<StaffReport>;
  releaseReport(id: string): Promise<StaffReport>;
  /** §20.10: closes every open report on the listing. */
  resolveReport(id: string, input: { action: ReportAction; note: string }): Promise<{ resolved_reports: number; action: ReportAction }>;

  /** §20.11: includes inactive reasons. */
  rejectionReasons(): Promise<RejectionReason[]>;
  createRejectionReason(input: RejectionReasonInput): Promise<RejectionReason>;
  updateRejectionReason(id: string, input: RejectionReasonPatch): Promise<RejectionReason>;

  /** §11.4.1: hold an office verification request for 15 minutes (call again to extend). */
  claimVerification(id: string): Promise<VerificationWithClaim>;
  releaseVerification(id: string): Promise<VerificationWithClaim>;
  /** §11.6 with commercial_registration_number. */
  decideVerification(id: string, input: VerificationDecisionInput): Promise<void>;
}

const listingOf = async (p: Promise<{ listing: StaffListing }>) => (await p).listing;

export const moderationHttp: ModerationApi = {
  listings: (params) => list('/listings', params),
  listing: async (id) => (await get<{ listing: StaffListing }>(`/listings/${id}`)).listing,
  settings: async () => (await get<{ settings: ListingSettings }>('/listings/settings')).settings,
  updateSettings: async (input) => (await put<{ settings: ListingSettings }>('/listings/settings', input)).settings,
  originalImage: (listingId, imageId) => blob(`/listings/${listingId}/images/${imageId}/original`),
  hide: (id, reason) => listingOf(post(`/listings/${id}/hide`, { reason })),
  unhide: (id, reason) => listingOf(post(`/listings/${id}/unhide`, { reason })),
  transfer: (input) => post('/listings/transfer-to-office', input),
  contactTasks: (params) => list('/listings/contact-tasks', params),
  resolveContactTask: async (id, note, outcome) =>
    (await post<{ task: { id: string; status: 'done'; outcome?: ContactOutcome | null } }>(`/listings/contact-tasks/${id}/resolve`, { note, outcome: outcome ?? null })).task,

  duplicates: (params) => list('/reviews/duplicates', params),
  claimDuplicate: async (id) => (await post<{ candidate: StaffDuplicate }>(`/reviews/duplicates/${id}/claim`)).candidate,
  releaseDuplicate: async (id) => (await post<{ candidate: StaffDuplicate }>(`/reviews/duplicates/${id}/release`)).candidate,
  decideDuplicate: async (id, decision) => (await post<{ candidate: { id: string; status: DuplicateStatus } }>(`/reviews/duplicates/${id}/decision`, { decision })).candidate,

  reports: (params) => list('/reviews/reports', params),
  claimReport: async (id) => (await post<{ report: StaffReport }>(`/reviews/reports/${id}/claim`)).report,
  releaseReport: async (id) => (await post<{ report: StaffReport }>(`/reviews/reports/${id}/release`)).report,
  resolveReport: (id, input) => post(`/reviews/reports/${id}/resolve`, input),

  rejectionReasons: () => items<RejectionReason>('/reviews/rejection-reasons'),
  createRejectionReason: async (input) => (await post<{ reason: RejectionReason }>('/reviews/rejection-reasons', input)).reason,
  updateRejectionReason: async (id, input) => (await patch<{ reason: RejectionReason }>(`/reviews/rejection-reasons/${id}`, input)).reason,

  claimVerification: async (id) => (await post<{ verification: VerificationWithClaim }>(`/organizations/verifications/${id}/claim`)).verification,
  releaseVerification: async (id) => (await post<{ verification: VerificationWithClaim }>(`/organizations/verifications/${id}/release`)).verification,
  decideVerification: async (id, { decision, reason, commercial_registration_number }) => {
    await post(`/organizations/verifications/${id}/decision`, {
      decision,
      ...(decision !== 'approved' && reason ? { reason } : {}),
      ...(decision === 'approved' && commercial_registration_number ? { commercial_registration_number } : {}),
    });
  },
};

/* ---------------------------------------------------------------- Mock (demo mode) */

const CLAIM_MS = 15 * 60_000;
const noClaim = (): ClaimState => ({ claimed_by: null, claim_expires_at: null, read_only: false, review_seconds: null });

/** Demo listings built from the shared seed, so duplicates, reports and tasks point at real rows. */
export const mockListings: StaffListing[] = seedListings().map((l, i) => {
  const office = i % 3 === 0;
  const hidden: string[] = i === 4 ? ['moderation'] : i === 7 ? ['availability', 'subscription'] : [];
  const archived = i === 10;
  return {
    id: l.id,
    reference: l.reference,
    publisher_type: office ? 'office' : 'owner',
    owner_user_id: uuid(),
    organization_id: office ? uuid() : null,
    status: i === 12 ? 'pending_review' : 'published',
    is_public: hidden.length === 0 && !archived && i !== 12,
    hidden_reasons: hidden,
    archived_at: archived ? hoursAgo(30) : null,
    archive_reason: archived ? 'sold' : null,
    title: l.title,
    price: { amount: l.price.amount, currency: l.price.currency },
    property_type_id: l.property_type?.id ?? null,
    purpose_id: l.purpose?.id ?? null,
    region_id: l.region?.id ?? null,
    neighborhood_id: l.neighborhood?.id ?? null,
    pending_revision_id: i === 12 ? uuid() : null,
    featured_until: null,
    published_at: l.published_at,
    availability_due_at: hoursAgo(-24 * (30 - i)),
    updated_at: hoursAgo(i * 4 + 1),
    revisions: [{
      id: uuid(), revision_number: 1, status: i === 12 ? 'submitted' : 'approved', submitted_at: hoursAgo(i * 4 + 30), decided_at: i === 12 ? null : hoursAgo(i * 4 + 20),
      decision_reason_code: null, decision_note: null,
      payload: { title_ar: l.title, title_en: l.title_en, price_amount: l.price.amount, price_currency: l.price.currency, ...l.attributes },
      images: [0, 1, 2].map((n) => ({ id: uuid(), display_order: n, content_hash: `sha256-${n}`, original_url: '' })),
    }],
  };
});
const L = (i: number) => mockListings[i % mockListings.length]!;

let mockSettings: ListingSettings = { availability_interval_days: 30, availability_response_days: 7, featured_duration_days: 7 };

const mockTasks: ContactTask[] = [1, 3, 5].map((n, i) => ({
  id: uuid(), status: 'open', listing: { id: L(n).id, reference: L(n).reference, owner_user_id: L(n).owner_user_id! },
  assigned_staff_id: null, outcome: null, resolution_note: null, created_at: hoursAgo(i * 9 + 3), resolved_at: null,
}));

const mockDuplicates: StaffDuplicate[] = [
  ['0.9700', { images: 1, area: 1, price: 1, description: 0.91 }],
  ['0.8500', { images: 1, area: 1, price: 0, description: 0.72 }],
  ['0.7100', { images: 0, area: 1, price: 1, description: 0.64 }],
].map(([score, signals], i) => ({
  id: uuid(), listing_id: L(i * 2 + 1).id, similar_listing_id: L(i * 2 + 2).id, score: score as string, signals,
  status: 'open' as DuplicateStatus, created_at: hoursAgo(i * 3 + 2), decided_at: null, ...noClaim(),
}));

const mockReports: StaffReport[] = [
  { reason: 'unavailable', description: 'العقار مؤجّر منذ شهر ولا يزال معروضًا', listing: 3 },
  { reason: 'incorrect_price', description: null, listing: 3 },
  { reason: 'suspected_fraud', description: null, listing: 8 },
  { reason: 'other', description: 'الرقم لا يجيب', listing: 9 },
].map((r, i) => ({
  id: uuid(), listing_id: L(r.listing).id, reason: r.reason, description: r.description, status: 'open' as ReportStatus,
  resolution: null, resolution_note: null, created_at: hoursAgo(i * 5 + 1), resolved_at: null, ...noClaim(),
}));

const mockReasons: RejectionReason[] = structuredClone(REJECTION_REASONS);

/** A claim held by someone else and still live. */
const heldByOther = (c: ClaimState, me: string) => !!c.claimed_by && c.claimed_by !== me && !!c.claim_expires_at && Date.parse(c.claim_expires_at) > Date.now();
const view = <T extends ClaimState & { status: string }>(row: T, me: string): T => {
  const live = !!row.claim_expires_at && Date.parse(row.claim_expires_at) > Date.now();
  return structuredClone({
    ...row,
    claimed_by: live ? row.claimed_by : null,
    claim_expires_at: live ? row.claim_expires_at : null,
    read_only: row.status !== 'open' || heldByOther(row, me),
  });
};
const hold = (row: ClaimState, me: string) => { row.claimed_by = me; row.claim_expires_at = new Date(Date.now() + CLAIM_MS).toISOString(); };
const drop = (row: ClaimState, me: string) => { if (row.claimed_by === me) { row.claimed_by = null; row.claim_expires_at = null; } };
const hideFor = (listingId: string) => {
  const l = mockListings.find((x) => x.id === listingId);
  if (l && !l.hidden_reasons.includes('moderation')) { l.hidden_reasons.push('moderation'); l.is_public = false; }
};

const verificationClaims = new Map<string, ClaimState>();
async function verificationView(id: string): Promise<VerificationWithClaim> {
  const d: OfficeVerificationDetail = await mockClient.organizations.verification(id);
  const me = currentStaff().id;
  const c = verificationClaims.get(id) ?? noClaim();
  const { decision: _decision, ...v } = d.verification;
  return { ...v, ...c, read_only: v.status !== 'pending' || heldByOther(c, me) };
}

export const moderationMock: ModerationApi = {
  async listings(p = {}) {
    authorize('listings.view');
    await delay();
    const q = p.search?.trim().toLowerCase();
    const rows = mockListings.filter((l) =>
      (!p.status || l.status === p.status)
      && (!p.publisher_type || l.publisher_type === p.publisher_type)
      && (!p.owner_user_id || l.owner_user_id === p.owner_user_id)
      && (!p.organization_id || l.organization_id === p.organization_id)
      && (p.created_by_staff === undefined || !!l.created_by_staff_id === p.created_by_staff)
      && (!p.reference || l.reference === p.reference)
      && (!q || l.reference.toLowerCase().includes(q) || (l.title ?? '').toLowerCase().includes(q))
      && (!p.visibility || (p.visibility === 'public' ? l.is_public : p.visibility === 'archived' ? !!l.archived_at : !l.archived_at && l.hidden_reasons.length > 0)))
      .map(({ revisions: _r, ...l }) => l);
    return paginate(rows, p.page, p.per_page ?? 25);
  },
  async listing(id) { authorize('listings.view'); await delay(); return structuredClone(find(mockListings, id)); },
  async settings() { authorize('listings.view'); await delay(); return { ...mockSettings }; },
  async updateSettings(input) {
    authorize('listings.settings.manage');
    await delay();
    const ranges: Record<keyof ListingSettings, [number, number]> = { availability_interval_days: [7, 180], availability_response_days: [1, 30], featured_duration_days: [1, 90] };
    for (const [k, [min, max]] of Object.entries(ranges)) {
      const v = input[k as keyof ListingSettings];
      if (v !== undefined && (!Number.isInteger(v) || v < min || v > max)) invalid(k, `The ${k.replace(/_/g, ' ')} field must be between ${min} and ${max}.`);
    }
    mockSettings = { ...mockSettings, ...input };
    return { ...mockSettings };
  },
  async originalImage(listingId, imageId) {
    authorize('listings.originals.view');
    await delay();
    const l = find(mockListings, listingId);
    const image = l.revisions?.flatMap((r) => r.images).find((x) => x.id === imageId);
    if (!image) fail(404, 'NOT_FOUND');
    return placeholderImage(`${l.reference} · ${image.display_order + 1}`, 20 + image.display_order * 60);
  },
  async hide(id, reason) {
    authorize('listings.manage');
    await delay();
    if (reason.trim().length < 3) invalid('reason', 'The reason field must be at least 3 characters.');
    const l = find(mockListings, id);
    hideFor(id);
    return structuredClone(l);
  },
  async unhide(id, reason) {
    authorize('listings.manage');
    await delay();
    if (reason.trim().length < 3) invalid('reason', 'The reason field must be at least 3 characters.');
    const l = find(mockListings, id);
    l.hidden_reasons = l.hidden_reasons.filter((r) => r !== 'moderation');
    l.is_public = l.status === 'published' && !l.archived_at && l.hidden_reasons.length === 0;
    return structuredClone(l);
  },
  async transfer({ organization_id, listing_ids, reason }) {
    authorize('listings.manage');
    await delay();
    if (reason.trim().length < 3) invalid('reason', 'The reason field must be at least 3 characters.');
    if (listing_ids.length === 0) invalid('listing_ids', 'Select at least one listing.');
    const rows = listing_ids.map((id) => mockListings.find((l) => l.id === id));
    if (rows.some((l) => !l || l.publisher_type !== 'owner')) fail(409, 'INVALID_LISTING_TRANSITION');
    for (const l of rows) { l!.publisher_type = 'office'; l!.organization_id = organization_id; }
    return { transferred: listing_ids };
  },
  async contactTasks(p = {}) {
    authorize('listings.follow_up');
    await delay();
    return paginate(mockTasks.filter((t) => t.status === (p.status ?? 'open')), p.page, p.per_page ?? 25);
  },
  async resolveContactTask(id, note, outcome) {
    const staff = authorize('listings.follow_up');
    await delay();
    const task = find(mockTasks, id);
    if (task.status !== 'open') fail(409, 'INVALID_LISTING_TRANSITION');
    if (note.trim().length < 3) invalid('note', 'The note field must be at least 3 characters.');
    Object.assign(task, { status: 'done', outcome: outcome ?? null, resolution_note: note, resolved_at: now(), assigned_staff_id: task.assigned_staff_id ?? staff.id });
    const l = mockListings.find((x) => x.id === task.listing.id);
    if (l && (outcome === 'sold' || outcome === 'rented')) { l.archived_at = now(); l.archive_reason = outcome; l.is_public = false; }
    return { id, status: 'done', outcome: outcome ?? null };
  },

  async duplicates(p = {}) {
    const me = authorize('listings.review').id;
    await delay();
    const rows = mockDuplicates.filter((d) => d.status === (p.status ?? 'open')).sort((a, b) => Number(b.score) - Number(a.score)).map((d) => view(d, me));
    return paginate(rows, p.page, p.per_page ?? 25);
  },
  async claimDuplicate(id) {
    const me = authorize('listings.reject').id;
    await delay(150);
    const d = find(mockDuplicates, id);
    if (d.status !== 'open') fail(409, 'DUPLICATE_ALREADY_DECIDED');
    if (heldByOther(d, me)) fail(409, 'REVIEW_TASK_LOCKED');
    hold(d, me);
    return view(d, me);
  },
  async releaseDuplicate(id) {
    const me = authorize('listings.reject').id;
    const d = find(mockDuplicates, id);
    drop(d, me);
    return view(d, me);
  },
  async decideDuplicate(id, decision) {
    const me = authorize('listings.reject').id;
    await delay();
    const d = find(mockDuplicates, id);
    if (d.status !== 'open') fail(409, 'DUPLICATE_ALREADY_DECIDED');
    if (heldByOther(d, me)) fail(409, 'REVIEW_TASK_LOCKED');
    d.status = decision;
    d.decided_at = now();
    d.review_seconds = Math.round((Date.now() - Date.parse(d.created_at)) / 1000);
    d.claimed_by = null; d.claim_expires_at = null;
    if (decision === 'confirmed') hideFor(d.listing_id);
    return { id, status: d.status };
  },

  async reports(p = {}) {
    const me = authorize('listing_reports.manage').id;
    await delay();
    const rows = mockReports.filter((r) => r.status === (p.status ?? 'open') && (!p.listing_id || r.listing_id === p.listing_id))
      .sort((a, b) => a.created_at.localeCompare(b.created_at)).map((r) => view(r, me));
    return paginate(rows, p.page, p.per_page ?? 25);
  },
  async claimReport(id) {
    const me = authorize('listing_reports.manage').id;
    await delay(150);
    const r = find(mockReports, id);
    if (r.status !== 'open') fail(409, 'REPORT_ALREADY_RESOLVED');
    const siblings = mockReports.filter((x) => x.listing_id === r.listing_id && x.status === 'open');
    if (siblings.some((x) => heldByOther(x, me))) fail(409, 'REVIEW_TASK_LOCKED');
    siblings.forEach((x) => hold(x, me));
    return view(r, me);
  },
  async releaseReport(id) {
    const me = authorize('listing_reports.manage').id;
    const r = find(mockReports, id);
    mockReports.filter((x) => x.listing_id === r.listing_id).forEach((x) => drop(x, me));
    return view(r, me);
  },
  async resolveReport(id, { action, note }) {
    const me = authorize('listing_reports.manage').id;
    await delay();
    if (note.trim().length < 3) invalid('note', 'The note field must be at least 3 characters.');
    const r = find(mockReports, id);
    if (r.status !== 'open') fail(409, 'REPORT_ALREADY_RESOLVED');
    const siblings = mockReports.filter((x) => x.listing_id === r.listing_id && x.status === 'open');
    if (siblings.some((x) => heldByOther(x, me))) fail(409, 'REVIEW_TASK_LOCKED');
    for (const x of siblings) {
      Object.assign(x, { status: 'resolved', resolution: action, resolution_note: note, resolved_at: now(), claimed_by: null, claim_expires_at: null });
      x.review_seconds = Math.round((Date.now() - Date.parse(x.created_at)) / 1000);
    }
    if (action === 'listing_hidden') hideFor(r.listing_id);
    return { resolved_reports: siblings.length, action };
  },

  async rejectionReasons() {
    authorize('listings.review');
    await delay();
    return structuredClone([...mockReasons].sort((a, b) => a.display_order - b.display_order || a.code.localeCompare(b.code)));
  },
  async createRejectionReason(input) {
    authorize('rejection_reasons.manage');
    await delay();
    if (!/^[a-z][a-z0-9_]*$/.test(input.code) || input.code.length > 80) invalid('code', 'The code format is invalid.');
    if (mockReasons.some((r) => r.code === input.code)) invalid('code', 'The code has already been taken.');
    if (!input.label_ar.trim()) invalid('label_ar', 'The label ar field is required.');
    if (!input.label_en.trim()) invalid('label_en', 'The label en field is required.');
    const reason: RejectionReason = { id: uuid(), code: input.code, label: { ar: input.label_ar, en: input.label_en }, is_active: true, display_order: input.display_order ?? 0 };
    mockReasons.push(reason);
    return structuredClone(reason);
  },
  async updateRejectionReason(id, input) {
    authorize('rejection_reasons.manage');
    await delay();
    const r = find(mockReasons, id);
    if (input.label_ar !== undefined) r.label.ar = input.label_ar;
    if (input.label_en !== undefined) r.label.en = input.label_en;
    if (input.display_order !== undefined) r.display_order = input.display_order;
    if (input.is_active !== undefined) r.is_active = input.is_active;
    return structuredClone(r);
  },

  async claimVerification(id) {
    const me = authorize('organizations.review').id;
    const v = await verificationView(id);
    if (v.status !== 'pending') fail(409, 'VERIFICATION_ALREADY_DECIDED');
    const c = verificationClaims.get(id) ?? noClaim();
    if (heldByOther(c, me)) fail(409, 'REVIEW_TASK_LOCKED');
    hold(c, me);
    verificationClaims.set(id, c);
    return verificationView(id);
  },
  async releaseVerification(id) {
    const me = authorize('organizations.review').id;
    const c = verificationClaims.get(id);
    if (c) drop(c, me);
    return verificationView(id);
  },
  async decideVerification(id, { decision, reason, commercial_registration_number }) {
    const me = authorize('organizations.review').id;
    const c = verificationClaims.get(id);
    if (c && heldByOther(c, me)) fail(409, 'REVIEW_TASK_LOCKED');
    if (decision === 'approved') {
      const d = await mockClient.organizations.verification(id);
      const crn = commercial_registration_number?.trim() ?? '';
      if (d.organization.has_commercial_registration_number === false && (crn.length < 2 || crn.length > 200)) {
        invalid('commercial_registration_number', 'The commercial registration number is required to approve this office.');
      }
    }
    await mockClient.organizations.decide(id, decision, reason);
    verificationClaims.delete(id);
  },
};
