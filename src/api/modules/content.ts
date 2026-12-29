/** Banners, app screens, FAQs, terms and privacy (§25) and campaigns (§26). */
import type { Paginated } from '@/domain/types';
import { blob, del, get, items, list, patch, post, upload, formData } from '../transport';
import {
  authorize, daysAgo, daysAhead, delay, fail, find, invalid, now, paginate, placeholderImage, uuid,
} from '../mock/kit';

export type AppScreenKey = 'splash' | 'welcome';

export const APP_SCREEN_FIELDS = {
  splash: ['tagline', 'location'],
  welcome: ['headline', 'body', 'primary_cta', 'secondary_cta', 'tertiary_cta'],
} as const;

export type AppScreenField = (typeof APP_SCREEN_FIELDS)[AppScreenKey][number];
export type AppScreenCopyKey = `${AppScreenField}_ar` | `${AppScreenField}_en`;
export type AppScreenCopy = Partial<Record<AppScreenCopyKey, string | null>>;

/** Splash or welcome screen the app shows before sign-in. */
export interface AppScreen extends AppScreenCopy {
  id: string;
  key: AppScreenKey;
  image_url: string | null;
  updated_by: string | null;
  updated_at: string | null;
}

/* ---------- Banners (§25.1–25.7) ---------- */

export const BANNER_PLACEMENTS = ['home_top', 'home_middle', 'search_top'] as const;
export type BannerPlacement = (typeof BANNER_PLACEMENTS)[number];
export const BANNER_STATUSES = ['inactive', 'scheduled', 'live', 'expired'] as const;
export type BannerStatus = (typeof BANNER_STATUSES)[number];
export const BANNER_LINK_TYPES = ['none', 'internal', 'external'] as const;
export type BannerLinkType = (typeof BANNER_LINK_TYPES)[number];
/** In-app screens a banner may open (`link_screen`). */
export const BANNER_SCREENS = ['home', 'search', 'listing', 'organization', 'services', 'packages', 'property_request'] as const;
export type BannerScreen = (typeof BANNER_SCREENS)[number];
/** The only screens that take (and require) `link_target_id`. */
export const BANNER_SCREENS_WITH_TARGET: readonly BannerScreen[] = ['listing', 'organization'];
/** `image` limit on create and replace: jpg/jpeg/png/webp up to 4096 KB. */
export const BANNER_IMAGE_MAX_KB = 4096;
export const BANNER_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'] as const;

export interface Banner {
  id: string;
  title_ar: string;
  title_en: string | null;
  subtitle_ar: string | null;
  subtitle_en: string | null;
  cta_label_ar: string | null;
  cta_label_en: string | null;
  image_url: string;
  placement: BannerPlacement;
  link: { type: BannerLinkType; screen: BannerScreen | null; target_id: string | null; url: string | null };
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  /** Computed by the server: inactive → scheduled → expired → live. */
  status: BannerStatus;
  display_order: number;
  created_by?: string | null;
  updated_by?: string | null;
  created_at?: string | null;
  updated_at?: string | null;
}

/**
 * Writable banner fields (§25.4 create, §25.5 update). The image goes separately. On update,
 * `link_type` is sent with any link change: it rewrites the whole link.
 */
export type BannerInput = {
  title_ar?: string;
  title_en?: string | null;
  subtitle_ar?: string | null;
  subtitle_en?: string | null;
  cta_label_ar?: string | null;
  cta_label_en?: string | null;
  placement?: BannerPlacement;
  link_type?: BannerLinkType;
  link_screen?: BannerScreen | null;
  link_target_id?: string | null;
  link_url?: string | null;
  starts_at?: string;
  ends_at?: string;
  is_active?: boolean;
  display_order?: number;
};

/* ---------- FAQs (§25.9) ---------- */

export interface Faq {
  id: string;
  question_ar: string;
  question_en: string | null;
  answer_ar: string;
  answer_en: string | null;
  display_order: number;
  is_active: boolean;
  created_at: string | null;
  updated_at: string | null;
}

export type FaqInput = {
  question_ar?: string;
  question_en?: string | null;
  answer_ar?: string;
  answer_en?: string | null;
  display_order?: number;
  is_active?: boolean;
};

/* ---------- Terms and privacy (§25.10) ---------- */

export const LEGAL_PAGE_TYPES = ['terms', 'privacy'] as const;
export type LegalPageType = (typeof LEGAL_PAGE_TYPES)[number];

/** One version of the terms or the privacy policy. A published version is frozen. */
export interface LegalPage {
  id: string;
  type: LegalPageType;
  version: string;
  title_ar: string;
  title_en: string | null;
  body_ar: string;
  body_en: string | null;
  format: 'text';
  /** The public "last updated": when the version was published. */
  updated_at: string | null;
  /** The website page for this type. */
  url: string;
  status: 'draft' | 'published';
  published_at: string | null;
  created_at: string | null;
  /** Last edit of the record. */
  edited_at: string | null;
}

export interface LegalPageList {
  items: LegalPage[];
  /** Id of the version the app and website show now, per type. */
  current: Record<LegalPageType, string | null>;
}

export type LegalPageInput = {
  version?: string;
  title_ar?: string;
  title_en?: string | null;
  body_ar?: string;
  body_en?: string | null;
};

/* ---------- Campaigns (§26) ---------- */

export const CAMPAIGN_CATEGORIES = ['marketing', 'operational'] as const;
export type CampaignCategory = (typeof CAMPAIGN_CATEGORIES)[number];
export const CAMPAIGN_STATUSES = ['draft', 'scheduled', 'sending', 'sent', 'cancelled'] as const;
export type CampaignStatus = (typeof CAMPAIGN_STATUSES)[number];
export const AUDIENCE_ACCOUNT_TYPES = ['individual', 'office', 'developer', 'investment_company'] as const;
export type AudienceAccountType = (typeof AUDIENCE_ACCOUNT_TYPES)[number];
export const AUDIENCE_LANGUAGES = ['ar', 'en'] as const;
export type AudienceLanguage = (typeof AUDIENCE_LANGUAGES)[number];
/** Most ids each audience list takes (§26.3). */
export const AUDIENCE_LIMITS = { region_ids: 50, purpose_ids: 10, property_type_ids: 30 } as const;
export const CAMPAIGN_SCREENS = ['home', 'listing', 'office', 'requests', 'services', 'notifications'] as const;
export type CampaignScreen = (typeof CAMPAIGN_SCREENS)[number];

/** Allowlisted segment; criteria combine with AND, an empty object means every active customer. */
export interface CampaignAudience {
  account_types?: AudienceAccountType[];
  region_ids?: string[];
  purpose_ids?: string[];
  property_type_ids?: string[];
  languages?: AudienceLanguage[];
}

export interface CampaignDeepLink {
  screen: CampaignScreen;
  target_id?: string | null;
}

/** A draft, or a campaign cancelled before any sending began (no sent_at, no recipients). */
export const campaignDeletable = (c: Pick<Campaign, 'status' | 'sent_at' | 'statistics'>) =>
  c.status === 'draft' || (c.status === 'cancelled' && !c.sent_at && !c.statistics?.recipients);

export interface Campaign {
  id: string;
  category: CampaignCategory;
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  audience: CampaignAudience;
  deep_link: CampaignDeepLink | null;
  status: CampaignStatus;
  scheduled_at: string | null;
  sent_at: string | null;
  cancelled_at?: string | null;
  statistics: { recipients: number; delivered: number; skipped: number; opened: number };
  created_at: string;
}

/** §26.3 body; every field is optional on a draft update (§26.4). */
export type CampaignInput = {
  category: CampaignCategory;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  audience: CampaignAudience;
  deep_link: CampaignDeepLink | null;
};

export interface ContentApi {
  appScreens(): Promise<AppScreen[]>;
  updateAppScreen(key: AppScreenKey, copy: AppScreenCopy): Promise<AppScreen>;
  appScreenImage(key: AppScreenKey): Promise<Blob>;
  replaceAppScreenImage(key: AppScreenKey, image: File): Promise<AppScreen>;
  banners(params?: { placement?: string; status?: string; page?: number; per_page?: number }): Promise<Paginated<Banner>>;
  banner(id: string): Promise<Banner>;
  bannerImage(id: string): Promise<Blob>;
  createBanner(fields: BannerInput, image: File): Promise<Banner>;
  updateBanner(id: string, input: BannerInput): Promise<Banner>;
  replaceBannerImage(id: string, image: File): Promise<Banner>;
  deleteBanner(id: string): Promise<void>;
  faqs(params?: { q?: string; is_active?: boolean }): Promise<Faq[]>;
  createFaq(input: FaqInput): Promise<Faq>;
  updateFaq(id: string, input: FaqInput): Promise<Faq>;
  deleteFaq(id: string): Promise<void>;
  legalPages(params?: { type?: LegalPageType }): Promise<LegalPageList>;
  legalPage(id: string): Promise<LegalPage>;
  createLegalPage(input: LegalPageInput & { type: LegalPageType }): Promise<LegalPage>;
  updateLegalPage(id: string, input: LegalPageInput): Promise<LegalPage>;
  publishLegalPage(id: string): Promise<LegalPage>;
  deleteLegalPage(id: string): Promise<void>;
  campaigns(params?: { status?: string; page?: number; per_page?: number }): Promise<Paginated<Campaign>>;
  campaign(id: string): Promise<Campaign>;
  createCampaign(input: CampaignInput): Promise<Campaign>;
  updateCampaign(id: string, input: Partial<CampaignInput>): Promise<Campaign>;
  previewCampaign(input: { category: CampaignCategory; audience: CampaignAudience }): Promise<{ recipients_count: number }>;
  sendCampaign(id: string, scheduled_at?: string | null): Promise<Campaign>;
  cancelCampaign(id: string): Promise<Campaign>;
  /** Draft, or cancelled before sending; otherwise 409 CAMPAIGN_NOT_DELETABLE. */
  deleteCampaign(id: string): Promise<void>;
}

const missing = (): never => fail(404, 'NOT_FOUND');

export const contentHttp: ContentApi = {
  appScreens: async () => (await get<{ items: AppScreen[] }>('/app-screens')).items,
  updateAppScreen: async (key, copy) => (await patch<{ screen: AppScreen }>(`/app-screens/${key}`, copy)).screen,
  appScreenImage: (key) => blob(`/app-screens/${key}/image`),
  replaceAppScreenImage: async (key, image) => (await upload<{ screen: AppScreen }>('POST', `/app-screens/${key}/image`, formData({ image }))).screen,
  banners: (params) => list('/banners', params),
  banner: async (id) => (await get<{ banner: Banner }>(`/banners/${id}`)).banner,
  bannerImage: (id) => blob(`/banners/${id}/image`),
  createBanner: async (fields, image) => (await upload<{ banner: Banner }>('POST', '/banners', formData({ ...fields, image }))).banner,
  updateBanner: async (id, input) => (await patch<{ banner: Banner }>(`/banners/${id}`, input)).banner,
  replaceBannerImage: async (id, image) => (await upload<{ banner: Banner }>('POST', `/banners/${id}/image`, formData({ image }))).banner,
  deleteBanner: async (id) => { await del(`/banners/${id}`); },
  faqs: (params) => items<Faq>('/faqs', { q: params?.q, is_active: params?.is_active }),
  createFaq: async (input) => (await post<{ faq: Faq }>('/faqs', input)).faq,
  updateFaq: async (id, input) => (await patch<{ faq: Faq }>(`/faqs/${id}`, input)).faq,
  deleteFaq: async (id) => { await del(`/faqs/${id}`); },
  legalPages: (params) => get<LegalPageList>('/legal-pages', { type: params?.type }),
  legalPage: async (id) => (await get<{ document: LegalPage }>(`/legal-pages/${id}`)).document,
  createLegalPage: async (input) => (await post<{ document: LegalPage }>('/legal-pages', input)).document,
  updateLegalPage: async (id, input) => (await patch<{ document: LegalPage }>(`/legal-pages/${id}`, input)).document,
  publishLegalPage: async (id) => (await post<{ document: LegalPage }>(`/legal-pages/${id}/publish`)).document,
  deleteLegalPage: async (id) => { await del(`/legal-pages/${id}`); },
  campaigns: (params) => list('/campaigns', params),
  campaign: async (id) => (await get<{ campaign: Campaign }>(`/campaigns/${id}`)).campaign,
  createCampaign: async (input) => (await post<{ campaign: Campaign }>('/campaigns', input)).campaign,
  updateCampaign: async (id, input) => (await patch<{ campaign: Campaign }>(`/campaigns/${id}`, input)).campaign,
  previewCampaign: (input) => post('/campaigns/preview', input),
  sendCampaign: async (id, scheduled_at) => (await post<{ campaign: Campaign }>(`/campaigns/${id}/send`, scheduled_at ? { scheduled_at } : {})).campaign,
  cancelCampaign: async (id) => (await post<{ campaign: Campaign }>(`/campaigns/${id}/cancel`)).campaign,
  deleteCampaign: async (id) => { await del(`/campaigns/${id}`); },
};

/* ---------- Mock: a few seeded rows and in-memory changes, with the API's main errors ---------- */

const mockScreens: AppScreen[] = [
  {
    id: uuid(), key: 'splash', image_url: null, updated_by: null, updated_at: now(),
    tagline_ar: 'من زاوية مختلفة', tagline_en: 'From a different angle',
    location_ar: 'دمشق · سوريا', location_en: 'Damascus · Syria',
  },
  {
    id: uuid(), key: 'welcome', image_url: null, updated_by: null, updated_at: now(),
    headline_ar: 'بيتك القادم، من زاوية مختلفة', headline_en: 'Your next home, from a different angle',
    body_ar: 'عقارات موثوقة ومراجَعة في دمشق وريفها', body_en: 'Trusted, reviewed properties in Damascus and its countryside',
    primary_cta_ar: 'ابدأ الآن', primary_cta_en: 'Get started',
    secondary_cta_ar: 'تصفّح كزائر', secondary_cta_en: 'Browse as guest',
    tertiary_cta_ar: 'تسجيل الدخول', tertiary_cta_en: 'Sign in',
  },
];
const mockScreenImages = new Map<AppScreenKey, Blob>();
const mockScreen = (key: AppScreenKey) => mockScreens.find((s) => s.key === key) ?? missing();

/** 422 unless `value` is a string of `min`–`max` characters. */
function mockText(field: string, value: unknown, min: number, max: number) {
  if (typeof value !== 'string' || value.trim().length < min) invalid(field, `The ${field} field must be at least ${min} characters.`);
  if ((value as string).length > max) invalid(field, `The ${field} field must not be greater than ${max} characters.`);
}

function mockImage(image: File, maxKb: number) {
  if (!/^image\/(jpeg|png|webp)$/.test(image.type)) invalid('image', 'The image field must be a file of type: jpg, jpeg, png, webp.');
  if (image.size > maxKb * 1024) invalid('image', `The image field must not be greater than ${maxKb} kilobytes.`);
}

function bannerStatusAt(b: Pick<Banner, 'is_active' | 'starts_at' | 'ends_at'>, at = Date.now()): BannerStatus {
  if (!b.is_active) return 'inactive';
  if (at < new Date(b.starts_at).getTime()) return 'scheduled';
  if (at >= new Date(b.ends_at).getTime()) return 'expired';
  return 'live';
}

const mockBanners: Banner[] = [
  {
    id: uuid(), title_ar: 'عروض الشتاء', title_en: 'Winter offers', subtitle_ar: 'خصومات على باقات المكاتب حتى 20%', subtitle_en: 'Up to 20% off office packages',
    cta_label_ar: 'تصفّح العروض', cta_label_en: 'Browse offers', image_url: '', placement: 'home_top',
    link: { type: 'internal', screen: 'packages', target_id: null, url: null },
    starts_at: daysAgo(5), ends_at: daysAhead(20), is_active: true, status: 'live', display_order: 0,
    created_by: null, updated_by: null, created_at: daysAgo(6), updated_at: daysAgo(6),
  },
  {
    id: uuid(), title_ar: 'خدمة التصوير الاحترافي', title_en: 'Professional photography', subtitle_ar: 'صوّر عقارك بجودة عالية', subtitle_en: null,
    cta_label_ar: 'اطلب الخدمة', cta_label_en: null, image_url: '', placement: 'search_top',
    link: { type: 'internal', screen: 'services', target_id: null, url: null },
    starts_at: daysAhead(3), ends_at: daysAhead(33), is_active: true, status: 'scheduled', display_order: 1,
    created_by: null, updated_by: null, created_at: daysAgo(1), updated_at: daysAgo(1),
  },
];
for (const b of mockBanners) b.image_url = `/api/v1/admin/banners/${b.id}/image`;
const mockBannerImages = new Map<string, Blob>();
const bannerOut = (b: Banner): Banner => structuredClone({ ...b, status: bannerStatusAt(b) });

function applyBanner(target: Banner, input: BannerInput, creating: boolean) {
  if (creating || input.title_ar !== undefined) mockText('title_ar', input.title_ar, 2, 200);
  if (creating && !input.placement) invalid('placement', 'The placement field is required.');
  if (creating && !input.starts_at) invalid('starts_at', 'The starts at field is required.');
  if (creating && !input.ends_at) invalid('ends_at', 'The ends at field is required.');
  if (!creating && (input.link_screen !== undefined || input.link_url !== undefined) && !input.link_type) {
    invalid('link_type', 'The link type field is required when the link changes.');
  }
  const type = input.link_type;
  if (type === 'internal' && !input.link_screen) invalid('link_screen', 'The link screen field is required when link type is internal.');
  if (type === 'internal' && input.link_screen && BANNER_SCREENS_WITH_TARGET.includes(input.link_screen) && !input.link_target_id) {
    invalid('link_target_id', 'The link target id field is required.');
  }
  if (type === 'external' && !/^https:\/\/[^\s/@]+\.[^\s@]+$/i.test(input.link_url ?? '')) invalid('link_url', 'The link url must be a valid https URL.');
  const startsAt = input.starts_at ?? target.starts_at;
  const endsAt = input.ends_at ?? target.ends_at;
  if (startsAt && endsAt && new Date(endsAt) <= new Date(startsAt)) invalid('ends_at', 'The display period must end after it starts.');

  const { link_type: _type, link_screen: _screen, link_target_id: _target, link_url: _url, ...plain } = input;
  Object.assign(target, Object.fromEntries(Object.entries(plain).filter(([, v]) => v !== undefined)));
  if (type) {
    target.link = {
      type,
      screen: type === 'internal' ? input.link_screen ?? null : null,
      target_id: type === 'internal' ? input.link_target_id ?? null : null,
      url: type === 'external' ? input.link_url ?? null : null,
    };
  }
}

const mockFaqs: Faq[] = [
  {
    id: uuid(), question_ar: 'كيف أنشر عقاري على Inside؟', question_en: 'How do I publish my property on INSIDE?',
    answer_ar: 'من «أضف عقار» اختر النوع والغرض، ثم أكمل البيانات والصور. يراجع فريقنا الإعلان قبل نشره.', answer_en: null,
    display_order: 10, is_active: true, created_at: daysAgo(20), updated_at: daysAgo(3),
  },
  {
    id: uuid(), question_ar: 'هل التسجيل مجاني؟', question_en: 'Is registration free?',
    answer_ar: 'نعم، إنشاء الحساب وتصفح العقارات مجانيان.', answer_en: 'Yes, creating an account and browsing listings are free.',
    display_order: 20, is_active: true, created_at: daysAgo(18), updated_at: daysAgo(18),
  },
  {
    id: uuid(), question_ar: 'كيف أتواصل مع مكتب عقاري؟', question_en: null,
    answer_ar: 'افتح صفحة العقار واضغط «تواصل»، وسيصلك رد المكتب عبر التطبيق.', answer_en: null,
    display_order: 30, is_active: false, created_at: daysAgo(4), updated_at: daysAgo(4),
  },
];

function applyFaq(target: Faq, input: FaqInput, creating: boolean) {
  if (creating || input.question_ar !== undefined) mockText('question_ar', input.question_ar, 3, 300);
  if (creating || input.answer_ar !== undefined) mockText('answer_ar', input.answer_ar, 3, 5000);
  if (input.display_order !== undefined && (input.display_order < 0 || input.display_order > 10000)) {
    invalid('display_order', 'The display order field must be between 0 and 10000.');
  }
  Object.assign(target, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)), { updated_at: now() });
}

const sortFaqs = (rows: Faq[]) =>
  [...rows].sort((a, b) => a.display_order - b.display_order || String(a.created_at).localeCompare(String(b.created_at)));

const legalBody = (lines: string[]) => lines.join('\n\n');
const mockLegal: LegalPage[] = [
  {
    id: uuid(), type: 'terms', version: '2026-12-01', title_ar: 'شروط الاستخدام', title_en: 'Terms of use',
    body_ar: legalBody(['1. عن Inside\nمنصة لعرض العقارات والبحث عنها في سوريا.', '2. الحساب\nأنت مسؤول عن صحة بياناتك وعن نشاط حسابك.']),
    body_en: null, format: 'text', updated_at: daysAgo(28), url: 'https://inside.example/terms', status: 'published',
    published_at: daysAgo(28), created_at: daysAgo(30), edited_at: daysAgo(28),
  },
  {
    id: uuid(), type: 'terms', version: '2027-01-01', title_ar: 'شروط الاستخدام', title_en: 'Terms of use',
    body_ar: legalBody(['1. عن Inside\nمنصة لعرض العقارات والبحث عنها في سوريا.', '2. الحساب\nأنت مسؤول عن صحة بياناتك وعن نشاط حسابك.', '3. الإعلانات\nيراجع فريقنا كل إعلان قبل نشره.']),
    body_en: null, format: 'text', updated_at: null, url: 'https://inside.example/terms', status: 'draft',
    published_at: null, created_at: daysAgo(2), edited_at: daysAgo(1),
  },
  {
    id: uuid(), type: 'privacy', version: '2026-12-01', title_ar: 'سياسة الخصوصية', title_en: 'Privacy policy',
    body_ar: legalBody(['نجمع رقم هاتفك لتأكيد حسابك فقط.', 'لا نعرض رقمك لأي جهة دون موافقتك.']),
    body_en: null, format: 'text', updated_at: daysAgo(28), url: 'https://inside.example/privacy', status: 'published',
    published_at: daysAgo(28), created_at: daysAgo(30), edited_at: daysAgo(28),
  },
];

function mockCurrentLegal(type: LegalPageType): LegalPage | undefined {
  return mockLegal.filter((p) => p.type === type && p.published_at)
    .sort((a, b) => String(b.published_at).localeCompare(String(a.published_at)))[0];
}

function applyLegal(target: LegalPage, input: LegalPageInput, creating: boolean) {
  if (creating || input.version !== undefined) {
    if (!/^[A-Za-z0-9._-]{1,40}$/.test(input.version ?? '')) invalid('version', 'The version field format is invalid.');
    if (mockLegal.some((p) => p.type === target.type && p.version === input.version && p.id !== target.id)) {
      invalid('version', 'The version has already been taken.');
    }
  }
  if (creating || input.title_ar !== undefined) mockText('title_ar', input.title_ar, 2, 200);
  if (creating || input.body_ar !== undefined) mockText('body_ar', input.body_ar, 20, 100000);
  Object.assign(target, Object.fromEntries(Object.entries(input).filter(([, v]) => v !== undefined)), { edited_at: now() });
}

const mockDraft = (id: string): LegalPage => {
  const page = find(mockLegal, id);
  if (page.published_at) fail(409, 'LEGAL_PAGE_PUBLISHED');
  return page;
};

const noStats = { recipients: 0, delivered: 0, skipped: 0, opened: 0 };
const mockCampaigns: Campaign[] = [
  {
    id: uuid(), category: 'marketing', title: { ar: 'عروض الشتاء', en: 'Winter offers' },
    body: { ar: 'خصومات حتى 20% على باقات المكاتب حتى نهاية الشهر.', en: 'Up to 20% off office packages until the end of the month.' },
    audience: { account_types: ['office'], languages: ['ar'] }, deep_link: { screen: 'home' },
    status: 'draft', scheduled_at: null, sent_at: null, cancelled_at: null, statistics: noStats, created_at: daysAgo(1),
  },
  {
    id: uuid(), category: 'operational', title: { ar: 'تحديث شروط الاستخدام', en: 'Terms of use updated' },
    body: { ar: 'حدّثنا شروط الاستخدام. اطّلع عليها من الإعدادات.', en: 'We updated the terms of use. Read them in Settings.' },
    audience: {}, deep_link: null, status: 'sent', scheduled_at: daysAgo(10), sent_at: daysAgo(10), cancelled_at: null,
    statistics: { recipients: 1240, delivered: 1228, skipped: 12, opened: 731 }, created_at: daysAgo(11),
  },
];

/** A stable, plausible audience size for demo mode. */
function mockAudienceSize(category: CampaignCategory, audience: CampaignAudience): number {
  let n = category === 'marketing' ? 860 : 1240;
  for (const key of ['account_types', 'region_ids', 'purpose_ids', 'property_type_ids', 'languages'] as const) {
    const picked = audience[key]?.length ?? 0;
    if (picked) n = Math.round(n * Math.min(0.9, 0.18 * picked + 0.1));
  }
  return n;
}

function checkCampaign(input: Partial<CampaignInput>, creating: boolean) {
  if (creating && !input.category) invalid('category', 'The category field is required.');
  for (const field of ['title_ar', 'title_en'] as const) if (creating || input[field] !== undefined) mockText(field, input[field], 2, 200);
  for (const field of ['body_ar', 'body_en'] as const) if (creating || input[field] !== undefined) mockText(field, input[field], 2, 1000);
}

const mockDraftCampaign = (id: string): Campaign => {
  const row = find(mockCampaigns, id);
  if (row.status !== 'draft') fail(409, 'CAMPAIGN_NOT_DRAFT');
  return row;
};

export const contentMock: ContentApi = {
  appScreens: async () => { authorize('content.view'); await delay(); return structuredClone(mockScreens); },
  updateAppScreen: async (key, copy) => {
    const staff = authorize('content.manage');
    await delay();
    const screen = mockScreen(key);
    const allowed = new Set<string>(APP_SCREEN_FIELDS[key].flatMap((f) => [`${f}_ar`, `${f}_en`]));
    for (const field of Object.keys(copy)) if (!allowed.has(field)) invalid(field, `The ${field} field is prohibited.`);
    Object.assign(screen, copy, { updated_by: staff.id, updated_at: now() });
    return structuredClone(screen);
  },
  appScreenImage: async (key) => { authorize('content.view'); await delay(); return mockScreenImages.get(key) ?? missing(); },
  replaceAppScreenImage: async (key, image) => {
    const staff = authorize('content.manage');
    await delay();
    mockImage(image, 8192);
    const screen = mockScreen(key);
    mockScreenImages.set(key, image);
    Object.assign(screen, { image_url: `/api/v1/admin/app-screens/${key}/image`, updated_by: staff.id, updated_at: now() });
    return structuredClone(screen);
  },

  banners: async (p) => {
    authorize('content.view');
    await delay();
    const rows = mockBanners.map(bannerOut)
      .filter((b) => (!p?.placement || b.placement === p.placement) && (!p?.status || b.status === p.status))
      .sort((a, b) => a.placement.localeCompare(b.placement) || a.display_order - b.display_order || b.starts_at.localeCompare(a.starts_at));
    return paginate(rows, p?.page, p?.per_page);
  },
  banner: async (id) => { authorize('content.view'); await delay(); return bannerOut(find(mockBanners, id)); },
  bannerImage: async (id) => {
    authorize('content.view');
    await delay();
    const row = find(mockBanners, id);
    return mockBannerImages.get(id) ?? placeholderImage(row.title_en ?? 'Banner', 28 + mockBanners.indexOf(row) * 160);
  },
  createBanner: async (fields, image) => {
    const staff = authorize('content.manage');
    await delay();
    if (!(image instanceof Blob)) invalid('image', 'The image field is required.');
    mockImage(image, BANNER_IMAGE_MAX_KB);
    const id = uuid();
    const row: Banner = {
      id, title_ar: '', title_en: null, subtitle_ar: null, subtitle_en: null, cta_label_ar: null, cta_label_en: null,
      image_url: `/api/v1/admin/banners/${id}/image`, placement: 'home_top', link: { type: 'none', screen: null, target_id: null, url: null },
      starts_at: now(), ends_at: now(), is_active: true, status: 'inactive', display_order: 0,
      created_by: staff.id, updated_by: null, created_at: now(), updated_at: now(),
    };
    applyBanner(row, fields, true);
    mockBanners.push(row);
    mockBannerImages.set(id, image);
    return bannerOut(row);
  },
  updateBanner: async (id, input) => {
    const staff = authorize('content.manage');
    await delay();
    const row = find(mockBanners, id);
    const next = structuredClone(row);
    applyBanner(next, input, false);
    Object.assign(row, next, { updated_by: staff.id, updated_at: now() });
    return bannerOut(row);
  },
  replaceBannerImage: async (id, image) => {
    const staff = authorize('content.manage');
    await delay();
    const row = find(mockBanners, id);
    mockImage(image, BANNER_IMAGE_MAX_KB);
    mockBannerImages.set(id, image);
    Object.assign(row, { updated_by: staff.id, updated_at: now() });
    return bannerOut(row);
  },
  deleteBanner: async (id) => {
    authorize('content.manage');
    await delay();
    mockBanners.splice(mockBanners.indexOf(find(mockBanners, id)), 1);
    mockBannerImages.delete(id);
  },

  faqs: async (p) => {
    authorize('content.view');
    await delay();
    const q = p?.q?.trim().toLowerCase();
    const rows = mockFaqs.filter((f) => (p?.is_active === undefined || f.is_active === p.is_active)
      && (!q || [f.question_ar, f.question_en, f.answer_ar, f.answer_en].some((s) => s?.toLowerCase().includes(q))));
    return structuredClone(sortFaqs(rows));
  },
  createFaq: async (input) => {
    authorize('content.manage');
    await delay();
    const row: Faq = {
      id: uuid(), question_ar: '', question_en: null, answer_ar: '', answer_en: null, display_order: 0, is_active: true,
      created_at: now(), updated_at: now(),
    };
    applyFaq(row, input, true);
    mockFaqs.push(row);
    return structuredClone(row);
  },
  updateFaq: async (id, input) => {
    authorize('content.manage');
    await delay();
    const row = find(mockFaqs, id);
    const next = structuredClone(row);
    applyFaq(next, input, false);
    Object.assign(row, next);
    return structuredClone(row);
  },
  deleteFaq: async (id) => {
    authorize('content.manage');
    await delay();
    mockFaqs.splice(mockFaqs.indexOf(find(mockFaqs, id)), 1);
  },

  legalPages: async (p) => {
    authorize('content.view');
    await delay();
    const rows = mockLegal.filter((r) => !p?.type || r.type === p.type)
      .sort((a, b) => a.type.localeCompare(b.type) || String(b.created_at).localeCompare(String(a.created_at)));
    return {
      items: structuredClone(rows),
      current: { terms: mockCurrentLegal('terms')?.id ?? null, privacy: mockCurrentLegal('privacy')?.id ?? null },
    };
  },
  legalPage: async (id) => { authorize('content.view'); await delay(); return structuredClone(find(mockLegal, id)); },
  createLegalPage: async ({ type, ...input }) => {
    authorize('content.manage');
    await delay();
    if (!LEGAL_PAGE_TYPES.includes(type)) invalid('type', 'The selected type is invalid.');
    const row: LegalPage = {
      id: uuid(), type, version: '', title_ar: '', title_en: null, body_ar: '', body_en: null, format: 'text', updated_at: null,
      url: `https://inside.example/${type}`, status: 'draft', published_at: null, created_at: now(), edited_at: now(),
    };
    applyLegal(row, input, true);
    mockLegal.push(row);
    return structuredClone(row);
  },
  updateLegalPage: async (id, input) => {
    authorize('content.manage');
    await delay();
    const row = mockDraft(id);
    const next = structuredClone(row);
    applyLegal(next, input, false);
    Object.assign(row, next);
    return structuredClone(row);
  },
  publishLegalPage: async (id) => {
    authorize('content.manage');
    await delay();
    const row = mockDraft(id);
    Object.assign(row, { status: 'published', published_at: now(), updated_at: now() });
    return structuredClone(row);
  },
  deleteLegalPage: async (id) => {
    authorize('content.manage');
    await delay();
    mockLegal.splice(mockLegal.indexOf(mockDraft(id)), 1);
  },

  campaigns: async (p) => {
    authorize('campaigns.view');
    await delay();
    const rows = mockCampaigns.filter((c) => !p?.status || c.status === p.status).sort((a, b) => b.created_at.localeCompare(a.created_at));
    return paginate(rows, p?.page, p?.per_page ?? 25);
  },
  campaign: async (id) => { authorize('campaigns.view'); await delay(); return structuredClone(find(mockCampaigns, id)); },
  createCampaign: async (input) => {
    authorize('campaigns.manage');
    await delay();
    checkCampaign(input, true);
    const row: Campaign = {
      id: uuid(), category: input.category, title: { ar: input.title_ar, en: input.title_en }, body: { ar: input.body_ar, en: input.body_en },
      audience: input.audience, deep_link: input.deep_link, status: 'draft', scheduled_at: null, sent_at: null, cancelled_at: null,
      statistics: noStats, created_at: now(),
    };
    mockCampaigns.push(row);
    return structuredClone(row);
  },
  updateCampaign: async (id, input) => {
    authorize('campaigns.manage');
    await delay();
    const row = mockDraftCampaign(id);
    checkCampaign(input, false);
    if (input.category) row.category = input.category;
    if (input.title_ar !== undefined) row.title.ar = input.title_ar;
    if (input.title_en !== undefined) row.title.en = input.title_en;
    if (input.body_ar !== undefined) row.body.ar = input.body_ar;
    if (input.body_en !== undefined) row.body.en = input.body_en;
    if (input.audience) row.audience = input.audience;
    if (input.deep_link !== undefined) row.deep_link = input.deep_link;
    return structuredClone(row);
  },
  previewCampaign: async ({ category, audience }) => {
    authorize('campaigns.manage');
    await delay();
    return { recipients_count: mockAudienceSize(category, audience) };
  },
  sendCampaign: async (id, scheduledAt) => {
    authorize('campaigns.send');
    await delay();
    const row = mockDraftCampaign(id);
    if (scheduledAt) {
      if (new Date(scheduledAt).getTime() <= Date.now()) invalid('scheduled_at', 'The scheduled at field must be a date after now.');
      Object.assign(row, { status: 'scheduled', scheduled_at: scheduledAt });
    } else {
      const recipients = mockAudienceSize(row.category, row.audience);
      const skipped = Math.round(recipients * 0.01);
      Object.assign(row, { status: 'sent', scheduled_at: now(), sent_at: now(), statistics: { recipients, delivered: recipients - skipped, skipped, opened: 0 } });
    }
    return structuredClone(row);
  },
  cancelCampaign: async (id) => {
    authorize('campaigns.manage');
    await delay();
    const row = find(mockCampaigns, id);
    if (row.status !== 'draft' && row.status !== 'scheduled') fail(409, 'CAMPAIGN_NOT_CANCELLABLE');
    Object.assign(row, { status: 'cancelled', cancelled_at: now() });
    return structuredClone(row);
  },
  deleteCampaign: async (id) => {
    authorize('campaigns.manage');
    await delay();
    const row = find(mockCampaigns, id);
    if (!campaignDeletable(row)) fail(409, 'CAMPAIGN_NOT_DELETABLE');
    mockCampaigns.splice(mockCampaigns.indexOf(row), 1);
  },
};
