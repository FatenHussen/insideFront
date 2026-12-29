import { describe, expect, it, vi } from 'vitest';
import type { Banner, Campaign } from '@/api/modules/content';
import { bannerDraftOf, bannerImageProblem, bannerPayload, bannerPeriodInvalid, emptyBannerDraft } from './bannerForm';
import { campaignDraftOf, campaignPayload, cleanAudience, emptyCampaignDraft } from './campaignForm';
import { endsTooEarly, fromLocalInput, toLocalInput } from './datetime';

// The real i18n module sets <html dir>, and these tests run without a DOM.
vi.mock('@/i18n', () => ({ default: { exists: () => false, t: (key: string) => key, language: 'ar' } }));

const banner: Banner = {
  id: 'b1', title_ar: 'عروض', title_en: null, subtitle_ar: null, subtitle_en: 'Sub', cta_label_ar: null, cta_label_en: null,
  image_url: '/api/v1/admin/banners/b1/image', placement: 'search_top',
  link: { type: 'internal', screen: 'listing', target_id: '9d3c1a52-6f2e-4c1b-9a77-2b8f0c1d4e5f', url: null },
  starts_at: '2027-01-01T08:00:00.000Z', ends_at: '2027-02-01T08:00:00.000Z', is_active: false, status: 'inactive', display_order: 3,
};

describe('datetime-local conversion', () => {
  it('round-trips an instant through the local input value', () => {
    const iso = '2027-03-04T05:06:00.000Z';
    expect(fromLocalInput(toLocalInput(iso))).toBe(iso);
  });

  it('treats empty and malformed values as missing', () => {
    expect(toLocalInput(null)).toBe('');
    expect(toLocalInput('not a date')).toBe('');
    expect(fromLocalInput('')).toBeNull();
    expect(fromLocalInput('2027-13')).toBeNull();
  });

  it('flags a period that does not end after it starts', () => {
    expect(endsTooEarly('2027-01-02T10:00', '2027-01-02T10:00')).toBe(true);
    expect(endsTooEarly('2027-01-02T10:00', '2027-01-02T09:59')).toBe(true);
    expect(endsTooEarly('2027-01-02T10:00', '2027-01-02T10:01')).toBe(false);
    expect(endsTooEarly('2027-01-02T10:00', '')).toBe(false);
  });
});

describe('banner payload (§25.4, §25.5)', () => {
  it('sends only the link fields of the chosen link type', () => {
    const d = { ...emptyBannerDraft(), title_ar: '  عروض ', ends_at: '2099-01-01T00:00', link_type: 'none' as const, link_screen: 'home' as const, link_url: 'https://x.y' };
    const body = bannerPayload(d);
    expect(body.title_ar).toBe('عروض');
    expect(body.link_type).toBe('none');
    expect(body).not.toHaveProperty('link_screen');
    expect(body).not.toHaveProperty('link_target_id');
    expect(body).not.toHaveProperty('link_url');

    const external = bannerPayload({ ...d, link_type: 'external', link_url: ' https://insidesy.com/offers ' });
    expect(external.link_url).toBe('https://insidesy.com/offers');
    expect(external).not.toHaveProperty('link_screen');
  });

  it('sends a target only for the screens that take one', () => {
    const home = bannerPayload({ ...emptyBannerDraft(), link_type: 'internal', link_screen: 'home', link_target_id: 'abc' });
    expect(home.link_screen).toBe('home');
    expect(home).not.toHaveProperty('link_target_id');

    const listing = bannerPayload(bannerDraftOf(banner));
    expect(listing).toMatchObject({ link_type: 'internal', link_screen: 'listing', link_target_id: banner.link.target_id });
  });

  it('round-trips a stored banner and clears empty optional text with null', () => {
    const body = bannerPayload(bannerDraftOf(banner));
    expect(body).toMatchObject({
      title_ar: 'عروض', title_en: null, subtitle_en: 'Sub', placement: 'search_top', is_active: false, display_order: 3,
      starts_at: banner.starts_at, ends_at: banner.ends_at,
    });
  });

  it('keeps an untouched stored date exactly, seconds included', () => {
    const stored = { ...banner, starts_at: '2027-01-01T08:00:42.000Z' };
    expect(bannerPayload(bannerDraftOf(stored), stored).starts_at).toBe('2027-01-01T08:00:42.000Z');
    const moved = { ...bannerDraftOf(stored), starts_at: toLocalInput('2027-01-03T08:00:00.000Z') };
    expect(bannerPayload(moved, stored).starts_at).toBe('2027-01-03T08:00:00.000Z');
  });

  it('checks the period and the image before sending', () => {
    expect(bannerPeriodInvalid({ ...bannerDraftOf(banner), ends_at: toLocalInput(banner.starts_at) })).toBe(true);
    expect(bannerPeriodInvalid(bannerDraftOf(banner))).toBe(false);
    expect(bannerImageProblem(new File(['x'], 'a.gif', { type: 'image/gif' }))).toBe('type');
    expect(bannerImageProblem(new File([new Uint8Array(4096 * 1024 + 1)], 'a.png', { type: 'image/png' }))).toBe('size');
    expect(bannerImageProblem(new File(['x'], 'a.webp', { type: 'image/webp' }))).toBeNull();
  });
});

describe('campaign payload (§26.3)', () => {
  it('drops empty audience lists and leaves {} for everyone', () => {
    expect(cleanAudience({ account_types: [], languages: ['ar', 'ar'], region_ids: [] })).toEqual({ languages: ['ar'] });
    expect(campaignPayload(emptyCampaignDraft()).audience).toEqual({});
  });

  it('builds the deep link from the screen and an optional target', () => {
    const d = { ...emptyCampaignDraft(), title_ar: ' عنوان ', screen: 'listing' as const, target_id: '' };
    expect(campaignPayload(d)).toMatchObject({ title_ar: 'عنوان', deep_link: { screen: 'listing' } });
    expect(campaignPayload(d).deep_link).not.toHaveProperty('target_id');
    expect(campaignPayload({ ...d, target_id: ' abc ' }).deep_link).toEqual({ screen: 'listing', target_id: 'abc' });
    expect(campaignPayload({ ...d, screen: '' }).deep_link).toBeNull();
  });

  it('reads a stored campaign back into the form', () => {
    const c: Campaign = {
      id: 'c1', category: 'operational', title: { ar: 'أ', en: 'A' }, body: { ar: 'ب', en: 'B' },
      audience: { region_ids: ['r1'], purpose_ids: [] }, deep_link: { screen: 'office', target_id: 'o1' }, status: 'draft',
      scheduled_at: null, sent_at: null, statistics: { recipients: 0, delivered: 0, skipped: 0, opened: 0 }, created_at: '2027-01-01T00:00:00Z',
    };
    expect(campaignDraftOf(c)).toMatchObject({ category: 'operational', audience: { region_ids: ['r1'] }, screen: 'office', target_id: 'o1' });
  });
});
