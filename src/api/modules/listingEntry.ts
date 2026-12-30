/**
 * Adding a listing for an existing owner or office, published at once without the review
 * queue (§21.10). Permission: listings.create. Steps 2–4 answer 404 for a listing a customer
 * published from the app.
 */
import { ApiError } from '../errors';
import { authorize, delay, fail, find, invalid, now, uuid } from '../mock/kit';
import { del, formData, patch, post, publicGet, put, upload } from '../transport';
import { mockListings, type ListingRevision, type StaffListing } from './moderation';

export type PublisherType = StaffListing['publisher_type'];

export type ListingCreateInput = { property_type_id: string; purpose_id: string } & (
  | { publisher_type: 'owner'; owner_user_id: string }
  | { publisher_type: 'office'; organization_id: string }
);

export const FURNISHING = ['furnished', 'semi_furnished', 'unfurnished'] as const;
export const CURRENCIES = ['USD', 'SYP'] as const;

/** A numeric, text, yes/no or option-id value; null removes it. */
export type AttributeValue = string | number | boolean | null;

/** Partial: only the keys sent change. The title, place and price cannot be cleared once saved. */
export interface ListingDraftPatch {
  property_type_id?: string;
  purpose_id?: string;
  region_id?: string;
  neighborhood_id?: string | null;
  title_ar?: string;
  title_en?: string | null;
  description?: string | null;
  address_line?: string | null;
  price_amount?: string;
  price_currency?: string;
  rooms?: number | null;
  floor?: number | null;
  bathrooms?: number | null;
  area_sqm?: number | null;
  furnishing?: string | null;
  attributes?: Record<string, AttributeValue>;
}

export interface UploadedImage { id: string; display_order: number; original_url: string }

export interface PublishInput {
  /** Owner listings only (must be true); the API refuses it for an office. */
  terms_confirmed?: true;
  /** 3–1000 characters, kept in the action log. */
  note: string;
}

/** The brokerage terms in force, which staff read to the owner by phone. */
export interface CurrentTerms {
  id: string;
  version_number: number;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
}

export interface ListingEntryApi {
  create(input: ListingCreateInput): Promise<StaffListing>;
  /** On a published listing this opens a new draft from the approved content, images copied under new ids. */
  updateDraft(id: string, input: ListingDraftPatch): Promise<StaffListing>;
  addImage(id: string, image: File): Promise<UploadedImage>;
  /** Every image of the draft exactly once, cover first. */
  orderImages(id: string, image_ids: string[]): Promise<StaffListing>;
  removeImage(id: string, imageId: string): Promise<void>;
  publish(id: string, input: PublishInput): Promise<StaffListing>;
  /** From the public API, so it needs no brokerage_terms permission; null when none is published. */
  currentTerms(): Promise<CurrentTerms | null>;
}

const listingOf = async (p: Promise<{ listing: StaffListing }>) => (await p).listing;

export const listingEntryHttp: ListingEntryApi = {
  create: (input) => listingOf(post('/listings', input)),
  updateDraft: (id, input) => listingOf(patch(`/listings/${id}/draft`, input)),
  addImage: async (id, image) => (await upload<{ image: UploadedImage }>('POST', `/listings/${id}/images`, formData({ image }))).image,
  orderImages: (id, image_ids) => listingOf(put(`/listings/${id}/images/order`, { image_ids })),
  removeImage: async (id, imageId) => { await del(`/listings/${id}/images/${imageId}`); },
  publish: (id, input) => listingOf(post(`/listings/${id}/publish`, input)),
  currentTerms: async () => {
    try {
      return (await publicGet<{ terms_version: CurrentTerms }>('/brokerage-terms/current')).terms_version;
    } catch (e) {
      if (e instanceof ApiError && e.status === 404) return null;
      throw e;
    }
  },
};

/* ---------------------------------------------------------------- Mock (demo mode) */

const OWNER_LIMIT = 3;

function entered(id: string): StaffListing {
  authorize('listings.create');
  const l = find(mockListings, id);
  if (!l.created_by_staff_id) fail(404, 'NOT_FOUND');
  return l;
}

/** The editable draft; like the API, an edit of a published listing starts from its newest version. */
function draftOf(l: StaffListing): ListingRevision {
  const revisions = (l.revisions ??= []);
  const latest = revisions[0];
  if (latest?.status === 'draft') return latest;
  const draft: ListingRevision = {
    id: uuid(), revision_number: (latest?.revision_number ?? 0) + 1, status: 'draft', submitted_at: null, decided_at: null,
    decision_reason_code: null, decision_note: null, payload: structuredClone(latest?.payload ?? {}),
    images: (latest?.images ?? []).map((i) => ({ ...i, id: uuid() })),
  };
  revisions.unshift(draft);
  return draft;
}

export const listingEntryMock: ListingEntryApi = {
  async create(input) {
    const staff = authorize('listings.create');
    await delay();
    const owner_user_id = input.publisher_type === 'owner' ? input.owner_user_id : uuid();
    if (input.publisher_type === 'owner' && mockListings.filter((l) => l.owner_user_id === owner_user_id && l.status === 'published' && !l.archived_at).length >= OWNER_LIMIT) {
      throw ApiError.fromBody(409, { error: { code: 'LISTING_LIMIT_REACHED', details: { limit: OWNER_LIMIT } } });
    }
    const listing: StaffListing = {
      id: uuid(), reference: `IN-${10001 + mockListings.length}`, publisher_type: input.publisher_type, owner_user_id,
      organization_id: input.publisher_type === 'office' ? input.organization_id : null, created_by_staff_id: staff.id,
      status: 'draft', is_public: false, hidden_reasons: [], archived_at: null, archive_reason: null, title: null,
      price: { amount: null, currency: null }, property_type_id: input.property_type_id, purpose_id: input.purpose_id,
      region_id: null, neighborhood_id: null, pending_revision_id: null, featured_until: null, published_at: null,
      availability_due_at: null, updated_at: now(), revisions: [],
    };
    draftOf(listing).payload = { property_type_id: input.property_type_id, purpose_id: input.purpose_id, attributes: {} };
    mockListings.unshift(listing);
    return structuredClone(listing);
  },
  async updateDraft(id, { attributes, ...fields }) {
    const l = entered(id);
    await delay();
    const draft = draftOf(l);
    const typeChanged = fields.property_type_id !== undefined && fields.property_type_id !== draft.payload.property_type_id;
    const merged = { ...(typeChanged ? {} : draft.payload.attributes as Record<string, AttributeValue>), ...attributes };
    draft.payload = { ...draft.payload, ...fields, attributes: Object.fromEntries(Object.entries(merged).filter(([, v]) => v !== null)) };
    l.updated_at = now();
    return structuredClone(l);
  },
  async addImage(id) {
    const l = entered(id);
    await delay();
    const draft = draftOf(l);
    if (draft.images.length >= 20) fail(422, 'IMAGE_LIMIT_REACHED');
    const image = { id: uuid(), display_order: draft.images.length ? Math.max(...draft.images.map((i) => i.display_order)) + 1 : 0, original_url: '' };
    draft.images.push({ ...image, content_hash: image.id });
    return image;
  },
  async orderImages(id, image_ids) {
    const l = entered(id);
    await delay();
    const draft = draftOf(l);
    if ([...image_ids].sort().join() !== draft.images.map((i) => i.id).sort().join()) invalid('image_ids', 'The order must list every image of the draft exactly once.');
    draft.images = image_ids.map((x, i) => ({ ...find(draft.images, x), display_order: i }));
    return structuredClone(l);
  },
  async removeImage(id, imageId) {
    const l = entered(id);
    await delay();
    const draft = draftOf(l);
    find(draft.images, imageId);
    draft.images = draft.images.filter((i) => i.id !== imageId);
  },
  async publish(id, input) {
    const l = entered(id);
    await delay();
    if (l.publisher_type === 'owner' && !input.terms_confirmed) invalid('terms_confirmed', 'The terms confirmed field is required.');
    if (l.publisher_type === 'office' && input.terms_confirmed !== undefined) invalid('terms_confirmed', 'The terms confirmed field is prohibited.');
    if (input.note.trim().length < 3) invalid('note', 'The note field must be at least 3 characters.');
    const draft = draftOf(l);
    const p = draft.payload as Record<string, string | null | undefined>;
    const errors: Record<string, string[]> = {};
    for (const f of ['region_id', 'price_amount', 'price_currency']) if (!p[f]) errors[f] = ['This field is required before submission.'];
    if (draft.images.length < 3) errors.images = ['A listing needs between 3 and 20 images.'];
    if (Object.keys(errors).length) throw ApiError.fromBody(422, { error: { code: 'LISTING_INCOMPLETE', details: { errors } } });
    p.title_ar ||= 'عقار جديد';
    for (const r of l.revisions!) if (r.status === 'approved') r.status = 'superseded';
    Object.assign(draft, { status: 'approved', submitted_at: now(), decided_at: now() });
    Object.assign(l, {
      status: 'published', is_public: l.hidden_reasons.length === 0, title: p.title_ar, price: { amount: p.price_amount, currency: p.price_currency },
      property_type_id: p.property_type_id, purpose_id: p.purpose_id, region_id: p.region_id, neighborhood_id: p.neighborhood_id ?? null,
      published_at: l.published_at ?? now(), updated_at: now(),
    });
    return structuredClone(l);
  },
  async currentTerms() {
    await delay();
    return {
      id: 'mock-terms', version_number: 1, title_ar: 'شروط الوساطة', title_en: 'Brokerage terms',
      body_ar: 'نص تجريبي لشروط الوساطة، يظهر في وضع العرض فقط.', body_en: 'Sample brokerage terms, shown in demo mode only.',
    };
  },
};
