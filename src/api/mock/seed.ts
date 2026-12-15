import type {
  AuditEntry, DuplicateCandidate, ListingReport, ListingSummary, OfficeVerificationDetail, PropertyRequest,
  ReviewTaskDetail, StaffProfile,
} from '@/domain/types';

/* ---------------------------------------------------------------- Team */

const REVIEW = ['listings.review', 'listings.approve', 'listings.reject', 'listing_reports.manage'];
const OFFICES = ['organizations.view', 'organizations.review', 'organizations.approve', 'organizations.reject', 'organizations.documents.view'];

/** Demo role → permissions, with the API's permission names (docs/DASHBOARD_API.md §5.1). */
export const ROLE_PERMISSIONS: Record<string, string[]> = {
  admin: [
    'staff.view', 'staff.create', 'staff.update', 'staff.suspend', 'staff.reactivate', 'roles.view', 'roles.manage',
    'customers.view', 'customers.suspend', 'customers.reactivate', 'sensitive_data.reveal', ...OFFICES, 'organizations.manage',
    ...REVIEW, 'requests.view', 'requests.view_all', 'requests.accept', 'requests.reject', 'requests.merge', 'requests.assign',
    'offers.send', 'subscriptions.view', 'promotions.view', 'catalog.view', 'settings.view', 'audit.view', 'audit.export',
  ],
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

export function makeListing(i: number, overrides: Partial<ListingSummary> = {}): ListingSummary {
  const purpose = overrides.purpose ?? (i % 3 === 0 ? 'rent' : 'sale');
  const owner = i % 4 === 0;
  const type = overrides.propertyType ?? pick(TYPES, i);
  const hood = overrides.neighborhood ?? pick(HOODS, i * 3);
  return {
    id: 1000 + i,
    reference: `INS-${String(24810 + i)}`,
    title: `${type} ${purpose === 'sale' ? 'للبيع' : 'للإيجار'} في ${hood}`,
    purpose,
    propertyType: type,
    neighborhood: hood,
    priceUsd: purpose === 'sale' ? 45_000 + ((i * 7919) % 160) * 1000 : 250 + ((i * 37) % 30) * 25,
    areaM2: 80 + ((i * 13) % 140),
    photos: 3 + (i % 15),
    publisherType: owner ? 'owner' : 'office',
    publisherName: owner ? 'Inside (مالك)' : pick(OFFICE_NAMES, i),
    state: 'in_review',
    ...overrides,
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

export function seedVerifications(): OfficeVerificationDetail[] {
  return OFFICE_NAMES.slice(0, 3).map((name, i) => {
    const organizationId = uuid(70, i);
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
        contact_numbers: [`+9639${String(41_000_000 + i * 1_234_567).slice(0, 8)}`], description: 'مكتب عقاري يعمل في دمشق منذ عشر سنوات.',
        has_logo: i !== 1, verification_status: 'pending', account_status: 'active', profile_version: 2, verified_at: null, created_at: hoursAgo(72 + i * 10),
      },
      documents,
    };
  });
}

/* ---------------------------------------------------------------- Requests & audit */

const REQUEST_STATES: PropertyRequest['state'][] = [
  'in_review', 'in_review', 'in_review', 'in_review', 'in_review',
  'active_searching', 'active_searching', 'active_offers_sent', 'active_offers_sent', 'active_viewing',
  'closed', 'rejected',
];

export function seedRequests(): PropertyRequest[] {
  return REQUEST_STATES.map((state, i) => {
    const purpose = i % 3 === 0 ? 'rent' : 'sale';
    const created = hoursAgo(4 + i * 9);
    const accepted = state.startsWith('active') || state === 'closed' ? hoursAgo(2 + i * 8) : undefined;
    const assignee = accepted ? (i % 2 ? TEAM[2]! : TEAM[3]!).profile : null;
    const offers = state === 'active_offers_sent' ? 2 + (i % 2) : state === 'active_viewing' ? 3 : state === 'closed' ? 4 : 0;
    const timeline: PropertyRequest['timeline'] = [{ at: created, actor: pick(SEEKERS, i), kind: 'state', text: 'أرسل الباحث الطلب' }];
    if (accepted) timeline.push({ at: accepted, actor: 'رنا الحلبي', kind: 'state', text: `قُبل الطلب وأُسند إلى ${assignee!.full_name}` });
    if (offers) timeline.push({ at: hoursAgo(1 + i * 6), actor: assignee!.full_name, kind: 'offer', text: `أُرسل ${offers} عروض مع ملاحظة` });
    if (state === 'active_viewing') timeline.push({ at: hoursAgo(1 + i * 3), actor: pick(SEEKERS, i), kind: 'reply', text: 'طلب الباحث معاينة العرض INS-24833' });
    return {
      id: 500 + i,
      reference: `REQ-${String(3100 + i)}`,
      seekerName: pick(SEEKERS, i),
      seekerPhoneMasked: `09•• ••• ${String(100 + ((i * 37) % 900))}`,
      purpose,
      propertyType: pick(TYPES, i + 1),
      neighborhoods: [pick(HOODS, i), pick(HOODS, i + 4)],
      budgetMinUsd: purpose === 'sale' ? 50_000 + i * 5000 : 200 + i * 20,
      budgetMaxUsd: purpose === 'sale' ? 90_000 + i * 8000 : 400 + i * 30,
      rooms: 2 + (i % 3),
      notes: i % 2 ? 'يفضّل طابقًا متوسطًا مع مصعد، قريبًا من المدارس.' : undefined,
      state,
      assignee: assignee && { id: assignee.id, name: assignee.full_name },
      createdAt: created,
      acceptedAt: accepted,
      firstOfferAt: offers ? hoursAgo(1 + i * 6) : undefined,
      offersCount: offers,
      matchesCount: 3 + (i % 6),
      timeline,
    };
  });
}

export function seedAudit(): AuditEntry[] {
  return [
    { id: 3, at: hoursAgo(1.2), actor: 'لمى عيسى', kind: 'access', action: 'كشف رقم باحث', subject: 'REQ-3107' },
    { id: 2, at: hoursAgo(3), actor: 'سامر خوري', kind: 'action', action: 'قبول إعلان', subject: 'INS-24799', before: 'قيد المراجعة', after: 'منشور' },
    { id: 1, at: hoursAgo(5), actor: 'رنا الحلبي', kind: 'action', action: 'تعديل سعر الصرف', subject: 'USD/SYP', before: '13,000', after: '13,250' },
  ];
}

export const PHONES = (id: number) => `09${String(30000000 + ((id * 7_654_321) % 69_999_999)).padStart(8, '0')}`;
