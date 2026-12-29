/** Listings administration and the review extras (§20, §21). */
import type { Paginated } from '@/domain/types';
import { blob, get, list, post, put } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export interface StaffListing {
  id: string;
  reference: string;
  publisher_type: 'owner' | 'office';
  owner_user_id: string | null;
  organization_id: string | null;
  status: string;
  is_public: boolean;
  hidden_reasons: string[];
  archived_at: string | null;
  archive_reason: string | null;
  title: string | null;
  price: { amount: string; currency: string } | null;
  property_type_id: string | null;
  purpose_id: string | null;
  region_id: string | null;
  neighborhood_id: string | null;
  pending_revision_id: string | null;
  featured_until: string | null;
  published_at: string | null;
  availability_due_at: string | null;
  updated_at: string;
  revisions?: {
    id: string;
    revision_number: number;
    status: string;
    submitted_at: string | null;
    decided_at: string | null;
    decision_reason_code: string | null;
    decision_note: string | null;
    payload: Record<string, unknown>;
    images: { id: string; display_order: number; content_hash: string; original_url: string }[];
  }[];
}

export interface ListingSettings {
  availability_interval_days: number;
  availability_response_days: number;
  featured_duration_days: number;
}

export interface ContactTask {
  id: string;
  status: 'open' | 'done';
  listing: { id: string; reference: string; owner_user_id: string };
  assigned_staff_id: string | null;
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
  page?: number;
  per_page?: number;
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
  resolveContactTask(id: string, note: string): Promise<{ id: string; status: 'done' }>;
}

const listingOf = async (p: Promise<{ listing: StaffListing }>) => (await p).listing;
const missing = (): never => fail(404, 'NOT_FOUND');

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
  resolveContactTask: async (id, note) => (await post<{ task: { id: string; status: 'done' } }>(`/listings/contact-tasks/${id}/resolve`, { note })).task,
};

export const moderationMock: ModerationApi = {
  listings: (p) => emptyPage(p?.page, p?.per_page, 'listings.view'),
  listing: async () => { authorize('listings.view'); await delay(); return missing(); },
  settings: async () => { authorize('listings.view'); await delay(); return { availability_interval_days: 30, availability_response_days: 7, featured_duration_days: 7 }; },
  updateSettings: async (input) => { authorize('listings.settings.manage'); await delay(); return { availability_interval_days: 30, availability_response_days: 7, featured_duration_days: 7, ...input }; },
  originalImage: async () => { authorize('listings.originals.view'); await delay(); return missing(); },
  hide: async () => { authorize('listings.manage'); await delay(); return missing(); },
  unhide: async () => { authorize('listings.manage'); await delay(); return missing(); },
  transfer: async () => { authorize('listings.manage'); await delay(); return { transferred: [] }; },
  contactTasks: (p) => emptyPage(p?.page, p?.per_page, 'listings.follow_up'),
  resolveContactTask: async (id) => { authorize('listings.follow_up'); await delay(); return { id, status: 'done' }; },
};
