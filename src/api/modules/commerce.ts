/** Packages, subscriptions, special discounts and manual promotions (§13–§16). */
import type { Paginated } from '@/domain/types';
import { del, get, list, patch, post } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export interface PackageVersion {
  id: string;
  package_id: string;
  package_code?: string | null;
  version_number: number;
  name_ar: string;
  name_en: string;
  description_ar: string | null;
  description_en: string | null;
  price_amount: string;
  price_currency: string;
  duration_days: number;
  listing_limit: number;
  featured_credit: number;
  social_publication_quota: number;
  includes_verified_badge: boolean;
  includes_search_priority: boolean;
  trial_available: boolean;
  tagline_ar: string | null;
  tagline_en: string | null;
  /** Price ÷ listing_limit, rounded half-up to 2 places; null when listing_limit is 0. */
  price_per_listing: { amount: string; currency: string } | null;
  is_current: boolean;
  status: 'draft' | 'published' | 'retired';
  published_at: string | null;
}

export interface Package {
  id: string;
  code: string;
  name_ar: string;
  name_en: string;
  is_active: boolean;
  display_order: number;
  versions?: PackageVersion[];
}

/** Office name sent with subscriptions, discounts and promotions by newer servers; null when the office is gone. */
export interface OrganizationSummary { id: string; commercial_name: string }
/** Listing summary on a listing promotion (newer servers). */
export interface ListingSummary { id: string; reference: string; title_ar: string | null; title_en: string | null }

export interface Subscription {
  id: string;
  organization_id: string;
  organization?: OrganizationSummary | null;
  package_version_id: string;
  package_id: string;
  package_code?: string | null;
  origin: string;
  status: string;
  grants_entitlement: boolean;
  starts_at: string;
  ends_at: string;
  activated_at?: string | null;
  expired_at?: string | null;
  /** From the terms snapshot taken at subscription time; null if the snapshot has no price. */
  price: { amount: string; currency: string } | null;
  duration_days: number | null;
  days_remaining: number | null;
  period_progress?: number | null;
  package: { name_ar: string | null; name_en: string | null; version_number: number | null };
  counters?: {
    listing_limit: number;
    featured_credit: { total: number; used: number; remaining: number };
    social_publication_quota: { total: number; used: number; remaining: number; period_end?: string | null };
  };
  features?: { verified_badge: boolean; search_priority: boolean };
  scheduled_change: null | {
    id: string; kind: string; package_version_id?: string; name_ar: string; name_en: string;
    listing_limit?: number; effective_at: string; requested_at?: string;
  };
}

export interface SubscriptionDetail {
  subscription: Subscription;
  organization: { id: string; commercial_name: string; verification_status: string; account_status: string } | null;
  events: { id: string; event: string; metadata: Record<string, unknown>; actor_type: string | null; actor_id: string | null; occurred_at: string }[];
}

export interface SpecialDiscount {
  id: string;
  organization_id: string;
  organization?: OrganizationSummary | null;
  package_version_id: string;
  discount_type: 'percentage' | 'fixed_amount';
  percentage: string | null;
  amount: string | null;
  amount_currency: string | null;
  max_uses: number;
  used_count: number;
  valid_from: string;
  valid_until: string;
  revoked_at: string | null;
  is_redeemable: boolean;
  note: string | null;
}

export interface Promotion {
  id: string;
  target_type: 'organization' | 'listing';
  target_id: string;
  /** Set when target_type is organization. */
  organization?: OrganizationSummary | null;
  /** Set when target_type is listing. */
  listing?: ListingSummary | null;
  placement: 'home' | 'search';
  source: 'manual' | 'paid';
  status: 'scheduled' | 'active' | 'ended' | 'cancelled';
  reason: string | null;
  starts_at: string;
  ends_at: string;
  payment_id: string | null;
  created_by?: string | null;
  cancelled_at?: string | null;
  cancellation_reason?: string | null;
  created_at: string;
}

/** POST /packages and PATCH /packages/{id} (§13.2–13.3). `code` is accepted on create only. */
export interface PackageInput {
  code?: string;
  name_ar?: string;
  name_en?: string;
  is_active?: boolean;
  display_order?: number;
}

/** POST /packages/{id}/versions and PATCH /packages/versions/{id} (§13.4–13.5). */
export interface PackageVersionInput {
  name_ar?: string;
  name_en?: string;
  description_ar?: string | null;
  description_en?: string | null;
  tagline_ar?: string | null;
  tagline_en?: string | null;
  price_amount?: string;
  /** USD only (BR-31). */
  price_currency?: 'USD';
  duration_days?: number;
  listing_limit?: number;
  featured_credit?: number;
  social_publication_quota?: number;
  includes_verified_badge?: boolean;
  includes_search_priority?: boolean;
  trial_available?: boolean;
}

/** POST /discounts (§15.2): `percentage`, or `amount` + `amount_currency`, depending on `discount_type`. */
export interface DiscountInput {
  organization_id: string;
  package_version_id: string;
  discount_type: 'percentage' | 'fixed_amount';
  percentage?: string;
  amount?: string;
  amount_currency?: 'USD';
  max_uses?: number;
  valid_from: string;
  valid_until: string;
  note?: string | null;
}

/** POST /promotions (§16.2). The server sets `ends_at` = `starts_at` + `duration_days`. */
export interface PromotionInput {
  target_type: 'organization' | 'listing';
  target_id: string;
  placement: 'home' | 'search';
  /** YYYY-MM-DD, today or later; omitted = now. */
  starts_at?: string;
  duration_days: number;
  reason: string;
}

export interface CommerceApi {
  packages(params?: { page?: number; per_page?: number }): Promise<Paginated<Package>>;
  package(id: string): Promise<Package>;
  createPackage(input: PackageInput & { code: string; name_ar: string; name_en: string }): Promise<Package>;
  updatePackage(id: string, input: Omit<PackageInput, 'code'>): Promise<Package>;
  createVersion(packageId: string, input: PackageVersionInput): Promise<PackageVersion>;
  updateVersion(id: string, input: PackageVersionInput): Promise<PackageVersion>;
  publishVersion(id: string): Promise<PackageVersion>;
  subscriptions(params?: { organization_id?: string; status?: string; page?: number; per_page?: number }): Promise<Paginated<Subscription>>;
  subscription(id: string): Promise<SubscriptionDetail>;
  cancelScheduledChange(id: string, reason: string): Promise<Subscription>;
  activateManually(input: { organization_id: string; package_version_id: string; duration_days: number; reason: string }): Promise<Subscription>;
  discounts(params?: { organization_id?: string; page?: number; per_page?: number }): Promise<Paginated<SpecialDiscount>>;
  discount(id: string): Promise<SpecialDiscount>;
  createDiscount(input: DiscountInput): Promise<SpecialDiscount>;
  revokeDiscount(id: string): Promise<SpecialDiscount>;
  promotions(params?: { target_id?: string; target_type?: string; placement?: string; status?: string; source?: string; payment_id?: string; page?: number; per_page?: number }): Promise<Paginated<Promotion>>;
  promotion(id: string): Promise<Promotion>;
  activatePromotion(input: PromotionInput): Promise<Promotion>;
  cancelPromotion(id: string, reason: string): Promise<Promotion>;
}

const missing = (): never => fail(404, 'NOT_FOUND');

export const commerceHttp: CommerceApi = {
  packages: (params) => list('/packages', params),
  package: async (id) => (await get<{ package: Package }>(`/packages/${id}`)).package,
  createPackage: async (input) => (await post<{ package: Package }>('/packages', input)).package,
  updatePackage: async (id, input) => (await patch<{ package: Package }>(`/packages/${id}`, input)).package,
  createVersion: async (packageId, input) => (await post<{ package_version: PackageVersion }>(`/packages/${packageId}/versions`, input)).package_version,
  updateVersion: async (id, input) => (await patch<{ package_version: PackageVersion }>(`/packages/versions/${id}`, input)).package_version,
  publishVersion: async (id) => (await post<{ package_version: PackageVersion }>(`/packages/versions/${id}/publish`)).package_version,
  subscriptions: (params) => list('/subscriptions', params),
  subscription: (id) => get(`/subscriptions/${id}`),
  cancelScheduledChange: async (id, reason) => (await del<{ subscription: Subscription }>(`/subscriptions/${id}/scheduled-change`, { reason })).subscription,
  activateManually: async (input) => (await post<{ subscription: Subscription }>('/subscriptions/manual-activation', input)).subscription,
  discounts: (params) => list('/discounts', params),
  discount: async (id) => (await get<{ special_discount: SpecialDiscount }>(`/discounts/${id}`)).special_discount,
  createDiscount: async (input) => (await post<{ special_discount: SpecialDiscount }>('/discounts', input)).special_discount,
  revokeDiscount: async (id) => (await post<{ special_discount: SpecialDiscount }>(`/discounts/${id}/revoke`)).special_discount,
  promotions: (params) => list('/promotions', params),
  promotion: async (id) => (await get<{ promotion: Promotion }>(`/promotions/${id}`)).promotion,
  activatePromotion: async (input) => (await post<{ promotion: Promotion }>('/promotions', input)).promotion,
  cancelPromotion: async (id, reason) => (await post<{ promotion: Promotion }>(`/promotions/${id}/cancel`, { reason })).promotion,
};

export const commerceMock: CommerceApi = {
  packages: (p) => emptyPage(p?.page, p?.per_page, 'packages.view'),
  package: async () => { authorize('packages.view'); await delay(); return missing(); },
  createPackage: async () => { authorize('packages.manage'); await delay(); return missing(); },
  updatePackage: async () => { authorize('packages.manage'); await delay(); return missing(); },
  createVersion: async () => { authorize('packages.manage'); await delay(); return missing(); },
  updateVersion: async () => { authorize('packages.manage'); await delay(); return missing(); },
  publishVersion: async () => { authorize('packages.manage'); await delay(); return missing(); },
  subscriptions: (p) => emptyPage(p?.page, p?.per_page, 'subscriptions.view'),
  subscription: async () => { authorize('subscriptions.view'); await delay(); return missing(); },
  cancelScheduledChange: async () => { authorize('subscriptions.activate_manually'); await delay(); return missing(); },
  activateManually: async () => { authorize('subscriptions.activate_manually'); await delay(); return missing(); },
  discounts: (p) => emptyPage(p?.page, p?.per_page, 'discounts.view'),
  discount: async () => { authorize('discounts.view'); await delay(); return missing(); },
  createDiscount: async () => { authorize('discounts.create'); await delay(); return missing(); },
  revokeDiscount: async () => { authorize('discounts.create'); await delay(); return missing(); },
  promotions: (p) => emptyPage(p?.page, p?.per_page, 'promotions.view'),
  promotion: async () => { authorize('promotions.view'); await delay(); return missing(); },
  activatePromotion: async () => { authorize('promotions.activate_manually'); await delay(); return missing(); },
  cancelPromotion: async () => { authorize('promotions.activate_manually'); await delay(); return missing(); },
};
