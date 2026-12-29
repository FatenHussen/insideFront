import type {
  Campaign, CampaignAudience, CampaignCategory, CampaignInput, CampaignScreen,
} from '@/api/modules/content';

/** What the campaign form edits. An empty `screen` means no deep link. */
export interface CampaignDraft {
  category: CampaignCategory;
  title_ar: string;
  title_en: string;
  body_ar: string;
  body_en: string;
  audience: CampaignAudience;
  screen: CampaignScreen | '';
  target_id: string;
}

export const AUDIENCE_KEYS = ['account_types', 'languages', 'region_ids', 'purpose_ids', 'property_type_ids'] as const;
export type AudienceKey = (typeof AUDIENCE_KEYS)[number];

export function emptyCampaignDraft(): CampaignDraft {
  return { category: 'marketing', title_ar: '', title_en: '', body_ar: '', body_en: '', audience: {}, screen: '', target_id: '' };
}

export function campaignDraftOf(c: Campaign): CampaignDraft {
  return {
    category: c.category, title_ar: c.title.ar, title_en: c.title.en, body_ar: c.body.ar, body_en: c.body.en,
    audience: cleanAudience(c.audience ?? {}), screen: c.deep_link?.screen ?? '', target_id: c.deep_link?.target_id ?? '',
  };
}

/** Drops empty lists and unknown keys: `{}` is the whole active customer base. */
export function cleanAudience(audience: CampaignAudience): CampaignAudience {
  const out: Record<string, string[]> = {};
  for (const key of AUDIENCE_KEYS) {
    const values = audience[key];
    if (Array.isArray(values) && values.length > 0) out[key] = [...new Set(values)];
  }
  return out as CampaignAudience;
}

/** The §26.3 body. `deep_link` is null without a screen, and carries `target_id` only when one was typed. */
export function campaignPayload(d: CampaignDraft): CampaignInput {
  const target = d.target_id.trim();
  return {
    category: d.category,
    title_ar: d.title_ar.trim(),
    title_en: d.title_en.trim(),
    body_ar: d.body_ar.trim(),
    body_en: d.body_en.trim(),
    audience: cleanAudience(d.audience),
    deep_link: d.screen ? { screen: d.screen, ...(target ? { target_id: target } : {}) } : null,
  };
}
