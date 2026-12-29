import type {
  AdminRequest, AuditLogEntry, CatalogItem, DuplicateCandidate, ListingReport, MatchedListing, OfficeVerificationDetail,
  PublicCatalogResource, RequestEvent, RequestOffer, ReviewTaskDetail, SensitiveAccessEntry, StaffProfile,
} from '@/domain/types';
import type { RequestStatus } from '@/domain/stateMachines';
import { ALL_PERMISSIONS } from './sections';

/* ---------------------------------------------------------------- Team */

const REVIEW = ['listings.review', 'listings.approve', 'listings.reject', 'listing_reports.manage'];
const OFFICES = ['organizations.view', 'organizations.review', 'organizations.approve', 'organizations.reject', 'organizations.documents.view'];

/** Demo role → permissions, with the API's permission names (docs/DASHBOARD_API.md §5.1). */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  // The demo admin holds every permission of the section map, like the seeded admin role.
  admin: ALL_PERMISSIONS,
  reviewer: [...REVIEW, ...OFFICES],
  follow_up: ['requests.view', 'requests.accept', 'requests.reject', 'requests.merge', 'offers.send', 'sensitive_data.reveal'],
  support: ['customers.view', 'customers.suspend', 'customers.reactivate', 'sensitive_data.reveal', 'organizations.view'],
  sales: ['organizations.view', 'subscriptions.view', 'promotions.view', 'discounts.view', 'discounts.create'],
};

export interface DemoStaff { profile: StaffProfile; password: string }

const member = (id: string, username: string, full_name: string, role: string, mfa_enrolled = true): DemoStaff => ({
  password: 'password',
  profile: {
    id, username, full_name, email: `${username}@inside.sy`, status: 'active', mfa_enrolled,
    roles: [role], permissions: [...(ROLE_PERMISSIONS[role] ?? [])].sort(),
  },
});

export const TEAM: DemoStaff[] = [
  member('0e1f6c2a-0001-4000-8000-000000000001', 'admin', 'رنا الحلبي', 'admin'),
  member('0e1f6c2a-0002-4000-8000-000000000002', 'reviewer', 'سامر خوري', 'reviewer'),
  member('0e1f6c2a-0003-4000-8000-000000000003', 'followup', 'لمى عيسى', 'follow_up'),
  member('0e1f6c2a-0004-4000-8000-000000000004', 'followup2', 'ماهر يوسف', 'follow_up'),
  member('0e1f6c2a-0005-4000-8000-000000000005', 'support', 'هبة النجار', 'support'),
  member('0e1f6c2a-0006-4000-8000-000000000006', 'sales', 'باسل درويش', 'sales'),
  // Signs in for the first time: walks through MFA enrollment.
  member('0e1f6c2a-0007-4000-8000-000000000007', 'newstaff', 'جود حسن', 'reviewer', false),
];

/* ---------------------------------------------------------------- Helpers */

const HOODS = ['المزة', 'المالكي', 'أبو رمانة', 'كفرسوسة', 'الشعلان', 'باب توما', 'المهاجرين', 'دمر', 'مشروع دمر', 'القصاع'];
const TYPES = ['شقة', 'شقة', 'شقة', 'محل تجاري', 'مكتب', 'فيلا'];
const OFFICE_NAMES = ['مكتب الشام العقاري', 'مكتب الياسمين', 'دار الأمان للعقارات', 'مكتب قاسيون'];
const SEEKERS = ['أحمد المصري', 'نور الدين حداد', 'ريم سليمان', 'خالد العلي', 'سلمى بركات', 'يزن طرابيشي', 'دانة الأحمد', 'عمر الشامي', 'جود حسن', 'مازن قباني', 'هالة زين', 'طارق ملا'];

const pick = <T,>(arr: readonly T[], i: number) => arr[i % arr.length] as T;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();
const uuid = (prefix: number, i: number) => `${String(prefix).padStart(8, '0')}-0000-4000-8000-${String(i).padStart(12, '0')}`;

/** The demo listing behind review task / match number `i`. */
function makeListing(i: number) {
  const purpose = i % 3 === 0 ? 'rent' : 'sale';
  const type = pick(TYPES, i);
  const hood = pick(HOODS, i * 3);
  return {
    reference: `INS-${String(24810 + i)}`,
    title: `${type} ${purpose === 'sale' ? 'للبيع' : 'للإيجار'} في ${hood}`,
    purpose,
    propertyType: type,
    neighborhood: hood,
    priceUsd: purpose === 'sale' ? 45_000 + ((i * 7919) % 160) * 1000 : 250 + ((i * 37) % 30) * 25,
    areaM2: 80 + ((i * 13) % 140),
    photos: 3 + (i % 15),
  };
}

/* ---------------------------------------------------------------- Review */

function revision(i: number, number: number, overrides: Record<string, unknown> = {}) {
  const l = makeListing(i);
  return {
    id: uuid(31, i * 10 + number),
    revision_number: number,
    payload: {
      title_ar: l.title, title_en: null, description: 'إكساء ديلوكس، طابق ثالث، قريب من الخدمات.',
      address_line: `${l.neighborhood}، دمشق`, price_amount: l.priceUsd, price_currency: 'USD',
      area_sqm: l.areaM2, rooms: 2 + (i % 3), bathrooms: 1 + (i % 2), floor: 3, furnishing: i % 2 ? 'furnished' : 'unfurnished',
      ...overrides,
    },
    images: Array.from({ length: l.photos }, (_, k) => ({ id: uuid(32, i * 100 + k), content_hash: `h${i}-${k}`, display_order: k, original_url: '' })),
  };
}

export function seedTasks(): ReviewTaskDetail[] {
  const tasks: ReviewTaskDetail[] = [];
  for (let i = 0; i < 12; i++) {
    const edited = i >= 8;
    const listingId = uuid(30, i);
    const submitted = revision(i, edited ? 2 : 1, edited ? { price_amount: 86_500, description: 'إكساء سوبر ديلوكس، طابق ثالث مع مصعد' } : {});
    const approved = edited ? revision(i, 1) : null;
    tasks.push({
      task: {
        id: uuid(20, i), queue: edited ? 'edited' : 'new', status: 'open', listing_id: listingId, revision_id: submitted.id,
        submitted_at: hoursAgo(i * 2 + 0.5), claimed_by: i === 3 ? TEAM[0]!.profile.id : null,
        claim_expires_at: i === 3 ? new Date(Date.now() + 10 * 60_000).toISOString() : null, read_only: false,
        decision: null, reason_code: null, reason_note: null, decided_at: null, review_seconds: null,
      },
      listing: { id: listingId, reference: makeListing(i).reference, publisher_type: i % 4 === 0 ? 'owner' : 'organization', organization_id: null, owner_user_id: null },
      submitted,
      approved,
      changes: approved ? {
        price_amount: { before: approved.payload.price_amount, after: submitted.payload.price_amount },
        description: { before: approved.payload.description, after: submitted.payload.description },
      } : null,
      duplicates: i === 5 ? [{ id: uuid(40, i), similar_listing_id: uuid(30, 90), score: 0.93, signals: ['images', 'price'] }] : [],
      open_reports: i === 6 ? 2 : 0,
    });
  }
  return tasks;
}

export const REJECTION_REASONS = [
  { code: 'insufficient_photos', ar: 'الصور غير كافية أو غير واضحة', en: 'Not enough clear photos' },
  { code: 'wrong_price', ar: 'السعر غير منطقي', en: 'Implausible price' },
  { code: 'duplicate_listing', ar: 'إعلان مكرر', en: 'Duplicate listing' },
  { code: 'contact_in_description', ar: 'وسائل تواصل في الوصف', en: 'Contact details in the description' },
].map((r, i) => ({ id: uuid(50, i), code: r.code, label: { ar: r.ar, en: r.en }, is_active: true, display_order: i }));

export function seedReports(): ListingReport[] {
  return [
    { reason: 'unavailable', description: 'العقار مؤجّر منذ شهر ولا يزال معروضًا' },
    { reason: 'incorrect_price', description: 'السعر المعروض غير صحيح عند الاتصال' },
    { reason: 'suspected_fraud', description: null },
  ].map((r, i) => ({
    id: uuid(60, i), listing_id: uuid(30, 70 + i), reason: r.reason, description: r.description, status: 'open',
    resolution: null, resolution_note: null, created_at: hoursAgo(i * 5 + 1), resolved_at: null,
  }));
}

export function seedDuplicates(): DuplicateCandidate[] {
  return [0.97, 0.91, 0.84].map((score, i) => ({
    id: uuid(40, 10 + i), listing_id: uuid(30, 80 + i), similar_listing_id: uuid(30, 60 + i), score,
    signals: ['images', 'address'], status: 'open', created_at: hoursAgo(i * 3 + 2),
  }));
}

const DAMASCUS = { id: uuid(74, 0), name_ar: 'دمشق', name_en: 'Damascus' };
/** Per demo office; the second one predates the onboarding fields (no region, images or CR number). */
const OFFICE_REGIONS = [
  { id: uuid(74, 1), name_ar: 'المزة', name_en: 'Mezzeh', governorate: DAMASCUS },
  null,
  { id: uuid(74, 3), name_ar: 'أبو رمانة', name_en: 'Abu Rummaneh', governorate: DAMASCUS },
];

/** Same path shape as the API's staff image routes, so http.ts → adminPath() would accept them too. */
export const officeImageUrl = (organizationId: string, kind: 'logo' | 'cover') => `/api/v1/admin/organizations/${organizationId}/${kind}`;

/** A stand-in for an uploaded office image: a monogram logo or a wide gradient cover. */
export function officeImageSvg(name: string, kind: 'logo' | 'cover'): string {
  const hue = [...name].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 360, 17);
  const word = name.split(/\s+/).find((w) => !['مكتب', 'دار'].includes(w)) ?? name;
  const initial = word.replace(/^ال/, '').charAt(0);
  if (kind === 'logo') {
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256"><rect width="256" height="256" rx="56" fill="hsl(${hue} 42% 34%)"/>`
      + `<text x="128" y="128" dy=".35em" text-anchor="middle" font-family="sans-serif" font-size="128" font-weight="700" fill="#fff">${initial}</text></svg>`;
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400"><defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">`
    + `<stop offset="0" stop-color="hsl(${hue} 45% 30%)"/><stop offset="1" stop-color="hsl(${(hue + 40) % 360} 50% 55%)"/></linearGradient></defs>`
    + '<rect width="1200" height="400" fill="url(#g)"/>'
    + '<g fill="#fff" fill-opacity=".14"><rect x="80" y="170" width="120" height="230"/><rect x="220" y="110" width="90" height="290"/>'
    + '<rect x="330" y="210" width="150" height="190"/><rect x="760" y="140" width="110" height="260"/><rect x="890" y="200" width="160" height="200"/></g></svg>';
}

export function seedVerifications(): OfficeVerificationDetail[] {
  return OFFICE_NAMES.slice(0, 3).map((name, i) => {
    const organizationId = uuid(70, i);
    const phone = `+9639${String(41_000_000 + i * 1_234_567).slice(0, 8)}`;
    const legacy = i === 1;
    const documents = [
      { id: uuid(71, i * 2), document_type: 'commercial_registration', original_name: 'السجل-التجاري.pdf', mime_type: 'application/pdf', size_bytes: 182_340, version: 1, is_current: true, uploaded_at: hoursAgo(30 + i) },
      { id: uuid(71, i * 2 + 1), document_type: 'owner_id', original_name: 'هوية-المالك.jpg', mime_type: 'image/jpeg', size_bytes: 94_210, version: 1, is_current: true, uploaded_at: hoursAgo(30 + i) },
    ];
    return {
      verification: {
        id: uuid(72, i), organization_id: organizationId, submission_version: 1 + (i % 2), profile_version: 2, status: 'pending',
        document_versions: Object.fromEntries(documents.map((d) => [d.id, d.version])), submitted_at: hoursAgo(20 - i * 4), decided_at: null, decision: null,
      },
      organization: {
        id: organizationId, slug: `office-${i}`, owner_user_id: uuid(73, i), commercial_name: name, address: `${pick(HOODS, i)}، دمشق`,
        contact_numbers: [phone], description: 'مكتب عقاري يعمل في دمشق منذ عشر سنوات.',
        has_logo: !legacy, logo_url: legacy ? null : officeImageUrl(organizationId, 'logo'),
        has_cover: i === 0, cover_url: i === 0 ? officeImageUrl(organizationId, 'cover') : null,
        region: OFFICE_REGIONS[i] ?? null, whatsapp_number: legacy ? null : phone,
        has_commercial_registration_number: !legacy,
        verification_status: 'pending', account_status: 'active', profile_version: 2, verified_at: null, created_at: hoursAgo(72 + i * 10),
      },
      documents,
    };
  });
}

/* ---------------------------------------------------------------- Catalog */

const label = ({ id, code, name_ar, name_en }: CatalogItem) => ({ id, code, name_ar, name_en });
const HOODS_EN = ['Mezzeh', 'Malki', 'Abu Rummaneh', 'Kafr Sousa', 'Shaalan', 'Bab Touma', 'Muhajireen', 'Dummar', 'Dummar Project', 'Qassaa'];

/** What GET /api/v1/public/catalog/{resource} returns (active records). */
export const CATALOG: Record<PublicCatalogResource, CatalogItem[]> = {
  'property-purposes': [
    { id: uuid(80, 0), code: 'sale', name_ar: 'بيع', name_en: 'Sale' },
    { id: uuid(80, 1), code: 'rent', name_ar: 'إيجار', name_en: 'Rent' },
  ],
  'property-types': [['apartment', 'شقة', 'Apartment'], ['shop', 'محل تجاري', 'Shop'], ['office', 'مكتب', 'Office'], ['villa', 'فيلا', 'Villa']]
    .map(([code, name_ar, name_en], i) => ({ id: uuid(81, i), code: code!, name_ar: name_ar!, name_en: name_en! })),
  regions: [{ id: DAMASCUS.id, code: 'damascus', name_ar: DAMASCUS.name_ar, name_en: DAMASCUS.name_en, parent_id: null }],
  neighborhoods: HOODS.map((name_ar, i) => ({ id: uuid(82, i), code: `hood-${i}`, name_ar, name_en: HOODS_EN[i]!, region_id: DAMASCUS.id })),
};

const purposeAt = (i: number) => CATALOG['property-purposes'][i % 3 === 0 ? 1 : 0]!;
const typeAt = (i: number) => pick(CATALOG['property-types'], i % 5 === 4 ? 1 + (i % 3) : 0);
const hoodAt = (i: number) => pick(CATALOG.neighborhoods, i);

/* ---------------------------------------------------------------- Listings that requests can be offered */

/** Published listings for matches and offers, with the catalog labels MatchedListingResource adds. */
export function seedListings(): MatchedListing[] {
  return Array.from({ length: 18 }, (_, i) => {
    const purpose = purposeAt(i);
    const type = typeAt(i);
    const hood = hoodAt(i * 3);
    const rent = purpose.code === 'rent';
    return {
      id: uuid(83, i),
      reference: `LST-${String(24810 + i)}`,
      title: `${type.name_ar} ${rent ? 'للإيجار' : 'للبيع'} في ${hood.name_ar}`,
      title_en: `${type.name_en} for ${rent ? 'rent' : 'sale'} in ${hood.name_en}`,
      price: { amount: `${rent ? 250 + ((i * 37) % 30) * 25 : 45_000 + ((i * 7919) % 160) * 1000}.0000`, currency: 'USD', period: rent ? 'monthly' : null },
      property_type: label(type), purpose: label(purpose), region: label(CATALOG.regions[0]!), neighborhood: label(hood),
      attributes: { rooms: 2 + (i % 3), bathrooms: 1 + (i % 2), floor: 1 + (i % 6), furnishing: i % 2 ? 'furnished' : 'unfurnished', area_sqm: 80 + ((i * 13) % 140) },
      published_at: hoursAgo(48 + i * 7),
      cover_image_url: null,
    };
  });
}

/* ---------------------------------------------------------------- Property requests */

/** A request as the mock stores it: the API object plus what GET /requests/{id} adds. */
export interface DemoRequest { request: AdminRequest; offers: RequestOffer[]; timeline: RequestEvent[] }

const REQUEST_STATUSES: RequestStatus[] = [
  'pending_review', 'pending_review', 'pending_review', 'pending_review', 'pending_review',
  'searching', 'searching', 'offers_received', 'offers_received', 'viewing',
  'closed', 'rejected',
];

const ADMIN_ID = TEAM[0]!.profile.id;

export function seedRequests(listings: MatchedListing[]): DemoRequest[] {
  return REQUEST_STATUSES.map((status, i) => {
    const id = uuid(84, i);
    const purpose = purposeAt(i);
    const rent = purpose.code === 'rent';
    const created = hoursAgo(4 + i * 9);
    const accepted = !['pending_review', 'rejected'].includes(status) ? hoursAgo(2 + i * 8) : null;
    // One pending request is already assigned, so a follow-up member (requests.view only) sees it.
    const assignee = accepted ? (i % 2 ? TEAM[2]! : TEAM[3]!).profile : i === 2 ? TEAM[2]!.profile : null;
    // Request 1 duplicates request 6 (same seeker): the merge demo.
    const seekerIndex = i === 1 ? 6 : i;
    // A new customer may skip the name step after verifying the phone.
    const seekerName = i === 3 ? null : pick(SEEKERS, seekerIndex);
    const seekerId = uuid(85, seekerIndex);
    const ev = (n: number, e: Omit<RequestEvent, 'id' | 'payload' | 'from_status' | 'to_status' | 'visible_to_seeker'> & Partial<RequestEvent>): RequestEvent => ({
      id: uuid(86, i * 20 + n), payload: {}, from_status: null, to_status: null, visible_to_seeker: true, ...e,
    });

    const timeline: RequestEvent[] = [ev(0, { event_type: 'request.submitted', actor_type: 'seeker', actor_id: seekerId, to_status: 'pending_review', occurred_at: created })];
    if (assignee) {
      timeline.push(ev(1, {
        event_type: 'request.assigned', actor_type: 'staff', actor_id: ADMIN_ID, payload: { assignee_id: assignee.id, previous_assignee_id: null },
        occurred_at: accepted ?? hoursAgo(3 + i * 9), visible_to_seeker: false,
      }));
    }
    if (accepted) timeline.push(ev(2, { event_type: 'request.accepted', actor_type: 'staff', actor_id: ADMIN_ID, from_status: 'pending_review', to_status: 'searching', occurred_at: accepted }));

    const offered = ['offers_received', 'viewing', 'closed'].includes(status)
      ? listings.filter((l) => l.purpose?.code === purpose.code).slice(i % 2, (i % 2) + 2 + (i % 2))
      : [];
    const sentAt = hoursAgo(1 + i * 6);
    const batch = uuid(87, i);
    // On the viewing request the seeker wants to see the first offer and turned down the second.
    const replied = status === 'viewing' && offered.length > 1;
    const offers: RequestOffer[] = offered.map((l, k) => ({
      id: uuid(88, i * 10 + k), batch_id: batch, note: 'عروض تناسب ميزانيتك', sent_at: sentAt, is_available: true,
      response: replied && k < 2 ? (k === 0 ? 'want_viewing' : 'not_suitable') : null,
      response_reason_code: replied && k === 1 ? 'price' : null,
      response_reason: replied && k === 1 ? 'السعر أعلى من ميزانيتي' : null,
      responded_at: replied && k < 2 ? hoursAgo(1 + i * 3 - k * 0.5) : null,
      sender: assignee ? { first_name: assignee.full_name.split(' ')[0]! } : null,
      listing: l, listing_id: l.id, sent_by: assignee?.id ?? null,
    }));
    if (offers.length) {
      timeline.push(ev(3, {
        event_type: 'offer.sent', actor_type: 'staff', actor_id: assignee!.id, from_status: 'searching', to_status: 'offers_received',
        payload: { batch_id: batch, offer_ids: offers.map((o) => o.id), listing_ids: offered.map((l) => l.id), note: 'عروض تناسب ميزانيتك' }, occurred_at: sentAt,
      }));
    }
    if (replied) {
      timeline.push(ev(4, {
        event_type: 'offer.responded', actor_type: 'seeker', actor_id: seekerId, from_status: 'offers_received', to_status: 'viewing',
        payload: { offer_id: offers[0]!.id, listing_id: offered[0]!.id, response: 'want_viewing', reason_code: null, reason: null }, occurred_at: offers[0]!.responded_at!,
      }));
      timeline.push(ev(10, {
        event_type: 'offer.responded', actor_type: 'seeker', actor_id: seekerId, from_status: 'viewing', to_status: 'viewing',
        payload: { offer_id: offers[1]!.id, listing_id: offered[1]!.id, response: 'not_suitable', reason_code: 'price', reason: offers[1]!.response_reason }, occurred_at: offers[1]!.responded_at!,
      }));
    }
    if (i % 4 === 1 && assignee) {
      timeline.push(ev(5, { event_type: 'note.added', actor_type: 'staff', actor_id: assignee.id, payload: { body: 'اتصلت بالباحث: يفضّل طابقًا متوسطًا مع مصعد.' }, occurred_at: hoursAgo(1 + i), visible_to_seeker: false }));
    }
    const closedAt = hoursAgo(1 + i);
    if (status === 'closed') {
      timeline.push(ev(6, { event_type: 'request.closed', actor_type: 'staff', actor_id: assignee!.id, from_status: 'offers_received', to_status: 'closed', payload: { reason: 'found_via_inside', closed_by: 'staff' }, occurred_at: closedAt }));
    }
    if (status === 'rejected') {
      timeline.push(ev(7, { event_type: 'request.rejected', actor_type: 'staff', actor_id: ADMIN_ID, from_status: 'pending_review', to_status: 'rejected', payload: { reason_code: 'out_of_coverage', note: null }, occurred_at: closedAt }));
    }
    // The open searching request whose seeker never answered "still searching?".
    const noResponse = i === 6;
    if (noResponse) {
      timeline.push(ev(8, { event_type: 'request.continuation_asked', actor_type: 'system', actor_id: null, occurred_at: hoursAgo(9 * 24) }));
      timeline.push(ev(9, { event_type: 'request.no_response_flagged', actor_type: 'system', actor_id: null, occurred_at: hoursAgo(2 * 24), visible_to_seeker: false }));
    }
    timeline.sort((a, b) => a.occurred_at.localeCompare(b.occurred_at));

    // The minimum is optional in the app: a request without one is stored as "0.0000".
    const min = i === 7 ? 0 : rent ? 200 + i * 20 : 50_000 + i * 5000;
    const max = rent ? 400 + i * 30 : 90_000 + i * 8000;
    return {
      request: {
        id,
        reference: `REQ-2612${String(10 + i).padStart(2, '0')}-${['7KQ2XM', 'P3D8LA', 'W9NC4T', 'B6HJ2R', 'Z2MX7E', 'Q8TF3K', 'L4VR9N', 'C7YA5P', 'H3KD8W', 'N5GU2S', 'F9EB6J', 'R2WP4Y'][i]}`,
        status,
        seeker: { id: seekerId, display_name: seekerName, phone_masked: `+963*******${String(10 + ((seekerIndex * 37) % 90))}` },
        criteria: {
          purpose_id: purpose.id, property_type_id: typeAt(i).id, region_id: DAMASCUS.id, neighborhood_id: i % 5 === 3 ? null : hoodAt(i * 3).id,
          budget: { min: `${min}.0000`, max: `${max}.0000`, currency: 'USD' },
          rooms: 2 + (i % 3), area_sqm: i % 2 ? 120 : null, floor: null, finishing: i % 2 ? 'deluxe' : null, furnishing: rent ? 'furnished' : null,
          legal_status: null, description: i % 2 ? 'يفضّل طابقًا متوسطًا مع مصعد، قريبًا من المدارس.' : null, rent_duration_months: rent ? 12 : null,
        },
        rejection: status === 'rejected' ? { reason_code: 'out_of_coverage', note: null, rejected_by: ADMIN_ID, rejected_at: closedAt } : null,
        closure: status === 'closed' ? { reason: 'found_via_inside', note: null, closed_by: 'staff', closed_at: closedAt, merged_into_id: null, merged_into_reference: null } : null,
        assigned_staff: assignee && { id: assignee.id, full_name: assignee.full_name, assigned_at: accepted ?? hoursAgo(3 + i * 9) },
        accepted_at: accepted,
        first_offer_at: offers.length ? sentAt : null,
        first_offer_latency_seconds: offers.length && accepted ? Math.max(0, Math.round((Date.parse(sentAt) - Date.parse(accepted)) / 1000)) : null,
        last_activity_at: timeline.at(-1)!.occurred_at,
        continuation_asked_at: noResponse ? hoursAgo(9 * 24) : null,
        no_response: noResponse,
        no_response_flagged_at: noResponse ? hoursAgo(2 * 24) : null,
        offers_count: offers.length,
        created_at: created,
        updated_at: timeline.at(-1)!.occurred_at,
      },
      offers,
      timeline,
    };
  });
}

/* ---------------------------------------------------------------- Audit */

export function seedAuditLogs(): AuditLogEntry[] {
  const entry = (n: number, e: Partial<AuditLogEntry> & Pick<AuditLogEntry, 'event_type' | 'occurred_at'>): AuditLogEntry => ({
    id: uuid(89, n), actor_type: 'staff_user', actor_id: ADMIN_ID, target_type: null, target_id: null, request_id: uuid(91, n),
    metadata: {}, before_values: {}, after_values: {}, ...e,
  });
  return [
    entry(3, { event_type: 'property_request.accepted', actor_id: TEAM[0]!.profile.id, target_type: 'property_request', target_id: uuid(84, 5), occurred_at: hoursAgo(2), before_values: { status: 'pending_review' }, after_values: { status: 'searching' } }),
    entry(2, { event_type: 'listing.review_decided', actor_id: TEAM[1]!.profile.id, target_type: 'listing', target_id: uuid(30, 40), occurred_at: hoursAgo(3), metadata: { decision: 'approve' } }),
    entry(1, { event_type: 'exchange_rate.created', target_type: 'exchange_rate', target_id: uuid(92, 1), occurred_at: hoursAgo(5), before_values: { rate: '13000' }, after_values: { rate: '13250' } }),
  ];
}

export function seedAccessLogs(): SensitiveAccessEntry[] {
  return [{
    id: uuid(93, 1), actor_type: 'staff_user', actor_id: TEAM[2]!.profile.id, target_type: 'customer', target_id: uuid(85, 7), field: 'phone',
    purpose: 'Property request REQ-261217-C7YA5P: ترتيب موعد معاينة', request_id: uuid(91, 10), occurred_at: hoursAgo(1.2),
  }];
}

/** A stand-in phone number for a demo customer id. */
export const PHONES = (id: string) => `+9639${String(30_000_000 + ([...id].reduce((h, c) => (h * 31 + c.charCodeAt(0)) % 69_999_999, 7))).padStart(8, '0')}`;
