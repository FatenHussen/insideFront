/**
 * Per-section translations, merged over ar.ts / en.ts by ../index.ts. Each module owns one
 * top-level key (its file name) and may add codes to `errors.*`.
 */
import * as account from './account';
import * as analytics from './analytics';
import * as audit from './audit';
import * as brokerage from './brokerage';
import * as commerce from './commerce';
import * as content from './content';
import * as investments from './investments';
import * as listingEntry from './listingEntry';
import * as moderation from './moderation';
import * as notifications from './notifications';
import * as organizations from './organizations';
import * as payments from './payments';
import * as services from './services';
import * as settings from './settings';
import * as social from './social';
import * as team from './team';
import * as ui from './ui';

const sections = { account, analytics, audit, brokerage, commerce, content, investments, listingEntry, moderation, notifications, organizations, payments, services, settings, social, team };

/** Sidebar labels for sections added after ar.ts/en.ts were written. */
const navAr = {
  listings: 'العقارات', team: 'الفريق والعملاء',
  officesSubtitle: 'المكاتب المسجّلة، باقاتها واشتراكاتها، والخصومات والترويج اليدوي',
  officesTabs: {
    organizations: 'المكاتب', capabilities: 'توثيق القدرات', packages: 'الباقات', subscriptions: 'الاشتراكات',
    discounts: 'الخصومات الخاصة', promotions: 'الترويج اليدوي',
  },
};
const navEn: typeof navAr = {
  listings: 'Listings', team: 'Team & customers',
  officesSubtitle: 'Registered offices, their packages and subscriptions, special discounts and manual promotion',
  officesTabs: {
    organizations: 'Offices', capabilities: 'Capability verification', packages: 'Packages', subscriptions: 'Subscriptions',
    discounts: 'Special discounts', promotions: 'Manual promotion',
  },
};

function build(lang: 'ar' | 'en') {
  const out: Record<string, unknown> = { ui: lang === 'ar' ? ui.ar : ui.en, nav: lang === 'ar' ? navAr : navEn };
  const errors: Record<string, string> = {};
  for (const [key, mod] of Object.entries(sections)) {
    out[key] = lang === 'ar' ? mod.ar : mod.en;
    Object.assign(errors, lang === 'ar' ? mod.errorsAr : mod.errorsEn);
  }
  out.errors = errors;
  return out;
}

export const modulesAr = build('ar');
export const modulesEn = build('en');
