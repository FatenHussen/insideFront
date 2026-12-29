/** Banners, app screens and campaigns (§25, §26). */
import type { Paginated } from '@/domain/types';
import { blob, del, get, list, patch, post, upload, formData } from '../transport';
import { authorize, delay, emptyPage, fail, invalid, now, uuid } from '../mock/kit';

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

export interface Banner {
  id: string;
  title_ar: string;
  title_en: string | null;
  subtitle_ar: string | null;
  subtitle_en: string | null;
  cta_label_ar: string | null;
  cta_label_en: string | null;
  image_url: string;
  placement: 'home_top' | 'home_middle' | 'search_top';
  link: { type: string; screen: string | null; target_id: string | null; url: string | null };
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  status: 'inactive' | 'scheduled' | 'live' | 'expired';
  display_order: number;
}

export interface Campaign {
  id: string;
  category: 'marketing' | 'operational';
  title: { ar: string; en: string };
  body: { ar: string; en: string };
  audience: Record<string, unknown>;
  deep_link: { screen: string; target_id?: string } | null;
  status: 'draft' | 'scheduled' | 'sending' | 'sent' | 'cancelled';
  scheduled_at: string | null;
  sent_at: string | null;
  statistics: { recipients: number; delivered: number; skipped: number; opened: number };
  created_at: string;
}

export interface ContentApi {
  appScreens(): Promise<AppScreen[]>;
  updateAppScreen(key: AppScreenKey, copy: AppScreenCopy): Promise<AppScreen>;
  appScreenImage(key: AppScreenKey): Promise<Blob>;
  replaceAppScreenImage(key: AppScreenKey, image: File): Promise<AppScreen>;
  banners(params?: { placement?: string; status?: string; page?: number; per_page?: number }): Promise<Paginated<Banner>>;
  banner(id: string): Promise<Banner>;
  bannerImage(id: string): Promise<Blob>;
  createBanner(fields: Record<string, unknown>, image: File): Promise<Banner>;
  updateBanner(id: string, input: Record<string, unknown>): Promise<Banner>;
  replaceBannerImage(id: string, image: File): Promise<Banner>;
  deleteBanner(id: string): Promise<void>;
  campaigns(params?: { status?: string; page?: number; per_page?: number }): Promise<Paginated<Campaign>>;
  campaign(id: string): Promise<Campaign>;
  createCampaign(input: Record<string, unknown>): Promise<Campaign>;
  updateCampaign(id: string, input: Record<string, unknown>): Promise<Campaign>;
  previewCampaign(input: { category: string; audience: Record<string, unknown> }): Promise<{ recipients_count: number }>;
  sendCampaign(id: string, scheduled_at?: string | null): Promise<Campaign>;
  cancelCampaign(id: string): Promise<Campaign>;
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
  campaigns: (params) => list('/campaigns', params),
  campaign: async (id) => (await get<{ campaign: Campaign }>(`/campaigns/${id}`)).campaign,
  createCampaign: async (input) => (await post<{ campaign: Campaign }>('/campaigns', input)).campaign,
  updateCampaign: async (id, input) => (await patch<{ campaign: Campaign }>(`/campaigns/${id}`, input)).campaign,
  previewCampaign: (input) => post('/campaigns/preview', input),
  sendCampaign: async (id, scheduled_at) => (await post<{ campaign: Campaign }>(`/campaigns/${id}/send`, scheduled_at ? { scheduled_at } : {})).campaign,
  cancelCampaign: async (id) => (await post<{ campaign: Campaign }>(`/campaigns/${id}/cancel`)).campaign,
};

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
    if (!/^image\/(jpeg|png|webp)$/.test(image.type)) invalid('image', 'The image field must be a file of type: jpg, jpeg, png, webp.');
    if (image.size > 8 * 1024 * 1024) invalid('image', 'The image field must not be greater than 8192 kilobytes.');
    const screen = mockScreen(key);
    mockScreenImages.set(key, image);
    Object.assign(screen, { image_url: `/api/v1/admin/app-screens/${key}/image`, updated_by: staff.id, updated_at: now() });
    return structuredClone(screen);
  },
  banners: (p) => emptyPage(p?.page, p?.per_page, 'content.view'),
  banner: async () => { authorize('content.view'); await delay(); return missing(); },
  bannerImage: async () => { authorize('content.view'); await delay(); return missing(); },
  createBanner: async () => { authorize('content.manage'); await delay(); return missing(); },
  updateBanner: async () => { authorize('content.manage'); await delay(); return missing(); },
  replaceBannerImage: async () => { authorize('content.manage'); await delay(); return missing(); },
  deleteBanner: async () => { authorize('content.manage'); await delay(); },
  campaigns: (p) => emptyPage(p?.page, p?.per_page, 'campaigns.view'),
  campaign: async () => { authorize('campaigns.view'); await delay(); return missing(); },
  createCampaign: async () => { authorize('campaigns.manage'); await delay(); return missing(); },
  updateCampaign: async () => { authorize('campaigns.manage'); await delay(); return missing(); },
  previewCampaign: async () => { authorize('campaigns.manage'); await delay(); return { recipients_count: 0 }; },
  sendCampaign: async () => { authorize('campaigns.send'); await delay(); return missing(); },
  cancelCampaign: async () => { authorize('campaigns.manage'); await delay(); return missing(); },
};
