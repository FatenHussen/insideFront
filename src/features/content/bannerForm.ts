import {
  BANNER_IMAGE_MAX_KB, BANNER_IMAGE_TYPES, BANNER_SCREENS_WITH_TARGET,
  type Banner, type BannerInput, type BannerLinkType, type BannerPlacement, type BannerScreen,
} from '@/api/modules/content';
import { endsTooEarly, fromLocalInput, localInputFromNow, toLocalInput } from './datetime';

/** What the banner form edits: strings as typed, dates as datetime-local values. */
export interface BannerDraft {
  title_ar: string;
  title_en: string;
  subtitle_ar: string;
  subtitle_en: string;
  cta_label_ar: string;
  cta_label_en: string;
  placement: BannerPlacement;
  link_type: BannerLinkType;
  link_screen: BannerScreen | '';
  link_target_id: string;
  link_url: string;
  starts_at: string;
  ends_at: string;
  is_active: boolean;
  display_order: string;
}

export const screenTakesTarget = (screen: BannerScreen | '' | null | undefined): boolean =>
  !!screen && BANNER_SCREENS_WITH_TARGET.includes(screen);

export function emptyBannerDraft(): BannerDraft {
  return {
    title_ar: '', title_en: '', subtitle_ar: '', subtitle_en: '', cta_label_ar: '', cta_label_en: '',
    placement: 'home_top', link_type: 'none', link_screen: '', link_target_id: '', link_url: '',
    starts_at: localInputFromNow(), ends_at: '', is_active: true, display_order: '0',
  };
}

export function bannerDraftOf(b: Banner): BannerDraft {
  return {
    title_ar: b.title_ar, title_en: b.title_en ?? '', subtitle_ar: b.subtitle_ar ?? '', subtitle_en: b.subtitle_en ?? '',
    cta_label_ar: b.cta_label_ar ?? '', cta_label_en: b.cta_label_en ?? '', placement: b.placement,
    link_type: b.link.type, link_screen: b.link.screen ?? '', link_target_id: b.link.target_id ?? '', link_url: b.link.url ?? '',
    starts_at: toLocalInput(b.starts_at), ends_at: toLocalInput(b.ends_at), is_active: b.is_active, display_order: String(b.display_order),
  };
}

const optional = (s: string) => s.trim() || null;

/**
 * The request body for §25.4 (multipart, where nulls are left out) and §25.5 (JSON, where
 * null clears a field). `link_type` is always sent, with only the link fields its type uses,
 * so the server rewrites the whole link and never sees a field it prohibits. When editing
 * `original`, an untouched date keeps its stored value (the input drops the seconds).
 */
export function bannerPayload(d: BannerDraft, original?: Banner): BannerInput {
  const date = (value: string, stored: string | undefined) =>
    (stored && value === toLocalInput(stored) ? stored : fromLocalInput(value) ?? undefined);
  const input: BannerInput = {
    title_ar: d.title_ar.trim(),
    title_en: optional(d.title_en),
    subtitle_ar: optional(d.subtitle_ar),
    subtitle_en: optional(d.subtitle_en),
    cta_label_ar: optional(d.cta_label_ar),
    cta_label_en: optional(d.cta_label_en),
    placement: d.placement,
    link_type: d.link_type,
    starts_at: date(d.starts_at, original?.starts_at),
    ends_at: date(d.ends_at, original?.ends_at),
    is_active: d.is_active,
  };
  if (d.display_order.trim() !== '') input.display_order = Number(d.display_order);
  if (d.link_type === 'internal') {
    input.link_screen = d.link_screen || null;
    if (screenTakesTarget(d.link_screen)) input.link_target_id = optional(d.link_target_id);
  }
  if (d.link_type === 'external') input.link_url = d.link_url.trim() || null;
  return input;
}

/** The display period ends at or before it starts (the server answers 422 on `ends_at`). */
export const bannerPeriodInvalid = (d: BannerDraft) => endsTooEarly(d.starts_at, d.ends_at);

/** Why an image file would be refused (§25.4 `image`), or null when it is fine. */
export function bannerImageProblem(file: File): 'type' | 'size' | null {
  if (!(BANNER_IMAGE_TYPES as readonly string[]).includes(file.type)) return 'type';
  if (file.size > BANNER_IMAGE_MAX_KB * 1024) return 'size';
  return null;
}
