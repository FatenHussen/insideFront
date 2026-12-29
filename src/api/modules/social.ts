/** Social publication requests, D2 gate (§29). */
import type { Paginated } from '@/domain/types';
import { list, post } from '../transport';
import { authorize, delay, emptyPage, fail } from '../mock/kit';

export const SOCIAL_STATUSES = ['new', 'scheduled', 'published', 'cancelled'] as const;

export interface SocialPublication {
  id: string;
  reference: string;
  listing_id: string;
  /** The listing the office asked to publish (missing from §29's sample; the controller sends it). */
  listing?: { id: string; reference: string | null; title_ar: string | null; title_en: string | null } | null;
  status: 'new' | 'scheduled' | 'published' | 'cancelled';
  period_start: string;
  scheduled_for: string | null;
  post_url: string | null;
  published_at: string | null;
  created_at: string;
  organization_id: string;
  handled_by: string | null;
  staff_note: string | null;
}

export interface SocialApi {
  list(params?: { status?: string; organization_id?: string; from?: string; to?: string; page?: number; per_page?: number }): Promise<Paginated<SocialPublication>>;
  schedule(id: string, scheduled_for: string, note?: string | null): Promise<SocialPublication>;
  publish(id: string, post_url: string): Promise<SocialPublication>;
}

const missing = (): never => fail(404, 'NOT_FOUND');

export const socialHttp: SocialApi = {
  list: (params) => list('/social-publications', params),
  schedule: async (id, scheduled_for, note) => (await post<{ item: SocialPublication }>(`/social-publications/${id}/schedule`, { scheduled_for, note: note ?? null })).item,
  publish: async (id, post_url) => (await post<{ item: SocialPublication }>(`/social-publications/${id}/publish`, { post_url })).item,
};

export const socialMock: SocialApi = {
  list: (p) => emptyPage(p?.page, p?.per_page, 'social_publications.manage'),
  schedule: async () => { authorize('social_publications.manage'); await delay(); return missing(); },
  publish: async () => { authorize('social_publications.manage'); await delay(); return missing(); },
};
