import type { AuditEntry, ListingSummary, PropertyRequest, ReviewItem, TeamMember } from '@/domain/types';

export const TEAM: (TeamMember & { password: string })[] = [
  { id: 1, name: 'رنا الحلبي', email: 'admin@inside.sy', role: 'admin', password: 'password' },
  { id: 2, name: 'سامر خوري', email: 'reviewer@inside.sy', role: 'reviewer', password: 'password' },
  { id: 3, name: 'لمى عيسى', email: 'followup@inside.sy', role: 'followup', password: 'password' },
  { id: 4, name: 'ماهر يوسف', email: 'followup2@inside.sy', role: 'followup', password: 'password' },
  { id: 5, name: 'هبة النجار', email: 'support@inside.sy', role: 'support', password: 'password' },
  { id: 6, name: 'باسل درويش', email: 'sales@inside.sy', role: 'sales', password: 'password' },
];

const HOODS = ['المزة', 'المالكي', 'أبو رمانة', 'كفرسوسة', 'الشعلان', 'باب توما', 'المهاجرين', 'دمر', 'مشروع دمر', 'القصاع'];
const TYPES = ['شقة', 'شقة', 'شقة', 'محل تجاري', 'مكتب', 'فيلا'];
const OFFICES = ['مكتب الشام العقاري', 'مكتب الياسمين', 'دار الأمان للعقارات', 'مكتب قاسيون'];
const SEEKERS = ['أحمد المصري', 'نور الدين حداد', 'ريم سليمان', 'خالد العلي', 'سلمى بركات', 'يزن طرابيشي', 'دانة الأحمد', 'عمر الشامي', 'جود حسن', 'مازن قباني', 'هالة زين', 'طارق ملا'];

const pick = <T,>(arr: readonly T[], i: number) => arr[i % arr.length] as T;
const hoursAgo = (h: number) => new Date(Date.now() - h * 3_600_000).toISOString();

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
    publisherName: owner ? 'Inside (مالك)' : pick(OFFICES, i),
    state: 'in_review',
    ...overrides,
  };
}

export function seedReview(): ReviewItem[] {
  const items: ReviewItem[] = [];
  let id = 1;
  for (let i = 0; i < 9; i++) items.push({ id: id++, queue: 'new', submittedAt: hoursAgo(i * 2 + 0.5), listing: makeListing(i) });
  for (let i = 9; i < 13; i++)
    items.push({
      id: id++, queue: 'edited', submittedAt: hoursAgo(i - 6),
      listing: makeListing(i, { state: 'published_edit_in_review' }),
      diff: [
        { field: 'السعر', before: '$92,000', after: '$86,500' },
        { field: 'عدد الصور', before: '6', after: '11' },
        ...(i % 2 ? [{ field: 'الوصف', before: 'إكساء ديلوكس، طابق ثالث', after: 'إكساء سوبر ديلوكس، طابق ثالث مع مصعد' }] : []),
      ],
    });
  for (let i = 13; i < 16; i++)
    items.push({
      id: id++, queue: 'duplicate', submittedAt: hoursAgo(i),
      listing: makeListing(i), duplicateOf: { reference: `INS-${24700 + i}`, similarity: 0.97 - (i - 13) * 0.06 },
    });
  for (let i = 16; i < 18; i++)
    items.push({
      id: id++, queue: 'reported', submittedAt: hoursAgo(i * 3),
      listing: makeListing(i, { state: 'published_visible' }),
      reportReason: i % 2 ? 'العقار مؤجّر منذ شهر ولا يزال معروضًا' : 'السعر المعروض غير صحيح عند الاتصال',
    });
  return items;
}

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
    const assignee = accepted ? (i % 2 ? TEAM[2]! : TEAM[3]!) : null;
    const offers = state === 'active_offers_sent' ? 2 + (i % 2) : state === 'active_viewing' ? 3 : state === 'closed' ? 4 : 0;
    const timeline: PropertyRequest['timeline'] = [{ at: created, actor: pick(SEEKERS, i), kind: 'state', text: 'أرسل الباحث الطلب' }];
    if (accepted) timeline.push({ at: accepted, actor: 'رنا الحلبي', kind: 'state', text: `قُبل الطلب وأُسند إلى ${assignee!.name}` });
    if (offers) timeline.push({ at: hoursAgo(1 + i * 6), actor: assignee!.name, kind: 'offer', text: `أُرسل ${offers} عروض مع ملاحظة` });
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
      assignee,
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
